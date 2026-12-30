import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { dkimSign } from "mailauth";
import { authenticateDomain, authenticateMessage, memoryResolver } from "../src/auth/check.js";
import { detectPostalAddress } from "../src/compliance/address.js";
import { reduceCaniemail } from "../src/compat/refresh.js";
import { analyzeLayout } from "../src/browser/layout.js";
import { renderHandlebars, renderLiquid, renderTemplateVariant } from "../src/templating/execute.js";
import { renderVelocitySubset } from "../src/templating/velocity.js";
import { checkHtml } from "../src/engine.js";
import { shell } from "./helpers.js";

describe("round 2 features", () => {
  it("detects international addresses, config addresses, and ESP tokens", () => {
    expect(detectPostalAddress("Harbor and Pine, 48 Harbor Lane, Portland, OR 97201").found).toBe(true);
    expect(detectPostalAddress("12 King Street, Sydney NSW 2000").found).toBe(true);
    expect(detectPostalAddress("Friedrichstraße 12, 10117 Berlin").found).toBe(true);
    expect(detectPostalAddress("{{ site_settings.company_street_address_1 }}").found).toBe(true);
    expect(detectPostalAddress("*|LIST:ADDRESSLINE|*").found).toBe(true);
    expect(detectPostalAddress("%%Member_Addr%% %%Member_City%%").found).toBe(true);
    expect(detectPostalAddress("Visit the tasting room", ["12 King Street, Sydney NSW 2000"]).found).toBe(false);
    expect(detectPostalAddress("Our office is at 12 King Street, Sydney NSW 2000", ["12 King Street, Sydney NSW 2000"]).found).toBe(true);
    expect(detectPostalAddress("No postal address here.").found).toBe(false);
  });

  it("checks SPF, DMARC, and BIMI with an injected resolver", async () => {
    const resolver = memoryResolver({
      "harborpine.example": ["v=spf1 include:_spf.harborpine.example -all"],
      "_dmarc.harborpine.example": ["v=DMARC1; p=reject; rua=mailto:dmarc@harborpine.example"],
      "default._bimi.harborpine.example": ["v=BIMI1; l=https://cdn.harborpine.example/logo.svg"],
    });
    const summary = await authenticateDomain("harborpine.example", resolver);
    expect(summary.spf?.result).toBe("record");
    expect(summary.dmarc?.policy).toBe("reject");
    expect(summary.bimi?.result).toBe("record");
  });

  it("verifies a DKIM signature without live DNS", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const privatePem = privateKey.export({ type: "pkcs1", format: "pem" }).toString();
    const publicDer = publicKey.export({ type: "spki", format: "der" });
    const message = [
      "From: Harbor and Pine <news@harborpine.example>",
      "To: reader@example.com",
      "Subject: Tasting box",
      "Date: Tue, 29 Dec 2026 12:00:00 +0000",
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=utf-8",
      "",
      "Hello from Harbor and Pine.",
      "",
    ].join("\r\n");
    const signed = await dkimSign(message, {
      canonicalization: "relaxed/relaxed",
      signatureData: [
        {
          signingDomain: "harborpine.example",
          selector: "s1",
          privateKey: privatePem,
        },
      ],
    });
    expect(signed.signatures).toMatch(/DKIM-Signature:/i);
    const raw = `${signed.signatures}${message}`;
    const resolver = memoryResolver({
      "s1._domainkey.harborpine.example": [`v=DKIM1; k=rsa; p=${publicDer.toString("base64")}`],
      "harborpine.example": ["v=spf1 -all"],
      "_dmarc.harborpine.example": ["v=DMARC1; p=none"],
    });
    const summary = await authenticateMessage(raw, { resolver, sender: "news@harborpine.example" });
    expect(summary.dkim.some((entry) => entry.result === "pass")).toBe(true);

    const tampered = await authenticateMessage(raw.replace("Hello from Harbor and Pine.", "Tampered body."), {
      resolver,
      sender: "news@harborpine.example",
    });
    expect(tampered.dkim.some((entry) => entry.result === "pass")).toBe(false);
  });

  it("renders Liquid and Handlebars without filesystem access", async () => {
    await expect(renderLiquid("<p>{% include 'secret' %}</p>", {})).rejects.toThrow(/filesystem|ENOENT|illegal|not found|Failed/i);
    const liquid = await renderLiquid("<p>Hello {{ name }}</p>", { name: "Ada" });
    expect(liquid).toContain("Hello Ada");
    const handlebars = await renderHandlebars("<p>Hello {{name}}</p>", { name: "Ada" });
    expect(handlebars).toContain("Hello Ada");
  });

  it("stops runaway Liquid and Handlebars templates", async () => {
    const started = Date.now();
    await expect(
      renderLiquid("{% for i in (1..100000000) %}xxxxxxxxxxxxxxxx{% endfor %}", {}, { timeoutMs: 300, maxOutputBytes: 1_500_000 }),
    ).rejects.toThrow(/exceeded|limit|memory/i);
    expect(Date.now() - started).toBeLessThan(3000);

    const handlebarsStarted = Date.now();
    const items = Array.from({ length: 4000 }, (_, index) => index);
    await expect(
      renderHandlebars("{{#each a}}{{#each ../a}}{{#each ../../a}}x{{/each}}{{/each}}{{/each}}", { a: items }, { timeoutMs: 300, maxOutputBytes: 1_500_000 }),
    ).rejects.toThrow(/exceeded/i);
    expect(Date.now() - handlebarsStarted).toBeLessThan(3000);
  });

  it("renders the documented Velocity subset and rejects unsafe directives", async () => {
    const html = renderVelocitySubset("#if($lead.vip)<p>VIP $lead.name</p>#else<p>Hello</p>#end", {
      lead: { vip: true, name: "Ada" },
    });
    expect(html).toContain("VIP Ada");
    expect(() => renderVelocitySubset("#include('secret')", {})).toThrow(/subset/);
  });

  it("rechecks a rendered Liquid variant", async () => {
    const rendered = await renderTemplateVariant(shell(`<p>{% if vip %}VIP offer{% endif %}</p><p>Harbor and Pine tasting box copy for the inbox.</p>`), "liquid", {
      vip: true,
    });
    expect(rendered).toContain("VIP offer");
    const result = await checkHtml(rendered, { scenarios: false });
    expect(result.findings.some((finding) => finding.ruleId === "content-lorem")).toBe(false);
  });

  it("flags overflow from layout boxes without launching a browser", () => {
    const issues = analyzeLayout(
      [
        {
          tag: "a",
          text: "Go",
          x: 0,
          y: 0,
          width: 20,
          height: 20,
          fontSize: 16,
          overflowHidden: false,
          scrollWidth: 20,
          clientWidth: 20,
          color: "rgb(0,0,0)",
          background: "rgb(255,255,255)",
          interactive: true,
        },
      ],
      375,
      720,
    );
    expect(issues.some((issue) => issue.ruleId === "browser-overflow")).toBe(true);
    expect(issues.some((issue) => issue.ruleId === "browser-tap-target")).toBe(true);
  });

  it("reduces Can I email stats to the latest result", () => {
    const snapshot = reduceCaniemail({
      last_update_date: "2026-12-01",
      data: [
        {
          slug: "css-display-flex",
          title: "flex",
          category: "css",
          url: "https://www.caniemail.com/features/css-display-flex/",
          stats: {
            outlook: {
              windows: [
                { version: "2016", support: "n" },
                { version: "2019", support: "n" },
              ],
            },
          },
        },
      ],
    });
    expect(snapshot.features[0]?.stats.outlook?.windows?.version).toBe("2019");
    expect(snapshot.copyright).toContain("Rémi Parmentier");

    const mapped = reduceCaniemail({
      last_update_date: "2026-09-16",
      data: [
        {
          slug: "css-display-flex",
          title: "flex",
          category: "css",
          url: "https://www.caniemail.com/features/css-display-flex/",
          stats: { outlook: { windows: { "2016": "n", "2019": "n #2" } } },
        },
      ],
    });
    expect(mapped.features[0]?.stats.outlook?.windows).toEqual({ version: "2019", support: "n", note: "2" });
  });
});
