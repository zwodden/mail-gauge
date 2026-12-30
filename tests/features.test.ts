import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkHtml, runRule } from "../src/engine.js";
import { expandInputs, loadInput } from "../src/input/collect.js";
import { parseEml } from "../src/parse/eml.js";
import { isPrivateAddress, isPrivateHost } from "../src/net/address.js";
import { matchesSelector } from "../src/style/cascade.js";
import { parseHtml } from "../src/parse/html.js";
import { formatHtml } from "../src/report/html.js";
import { scanTemplates } from "../src/templating/scan.js";
import { shell } from "./helpers.js";

describe("usability and accuracy", () => {
  it("does not treat HubSpot HubL as mixed Liquid", () => {
    const scan = scanTemplates(`<p>Hi {{ contact.firstname }}</p>{% if contact.firstname %}<p>Hi</p>{% endif %}<a href="{{ unsubscribe_link }}">Unsubscribe</a>`);
    expect(scan.mixed).toBe(false);
    expect(scan.detected).toContain("hubspot");
    expect(scan.detected).not.toContain("liquid");
  });

  it("allows Gmail JSON-LD and complete AMPscript server scripts", async () => {
    const jsonLd = await runRule("security-script", shell(`<script type="application/ld+json">{"@context":"https://schema.org"}</script>`));
    const amp = await runRule("security-script", shell(`<script runat="server" language="ampscript">Write(@name)</script>`));
    expect(jsonLd).toEqual([]);
    expect(amp).toEqual([]);
  });

  it("does not require a media query for a fluid hybrid layout", async () => {
    const findings = await runRule(
      "responsive-media-query",
      `<!DOCTYPE html><html lang="en"><head><title>x</title></head><body><table width="100%" style="width:100%;max-width:600px;"><tr><td>Hi</td></tr></table></body></html>`,
    );
    expect(findings).toEqual([]);
  });

  it("honours inline disable comments", async () => {
    const html = shell(`<!-- mail-gauge-disable img-alt --><img src="https://cdn.harborpine.example/logo.png" width="10" height="10"><!-- mail-gauge-enable img-alt -->`);
    const result = await checkHtml(html, { ignore: [] });
    expect(result.findings.some((finding) => finding.ruleId === "img-alt")).toBe(false);
  });

  it("runs a custom rule from the API", async () => {
    const result = await checkHtml(shell(`<p>Harbor and Pine</p>`), {
      customRules: [
        {
          meta: {
            id: "custom-brand",
            category: "content",
            severity: "warning",
            title: "Brand mention",
            summary: "Example custom rule",
            rationale: "Teams can add local checks.",
            fix: "Mention the brand.",
          },
          check: (ctx) => (ctx.source.includes("Harbor and Pine") ? [] : [{ message: "Brand missing." }]),
        },
      ],
    });
    expect(result.coverage.rulesRun).toContain("custom-brand");
  });

  it("matches descendant and attribute selectors used in email CSS", () => {
    const parsed = parseHtml(`<table class="card"><tr><td><a class="cta" href="https://harborpine.example">Go</a></td></tr></table>`);
    const anchor = parsed.elements.find((element) => element.tagName === "a");
    expect(anchor).toBeDefined();
    expect(matchesSelector(anchor!, "table.card a.cta")).toBe(true);
    expect(matchesSelector(anchor!, "a[href]")).toBe(true);
    expect(matchesSelector(anchor!, "div a")).toBe(false);
  });

  it("parses multipart eml and exposes headers", () => {
    const eml = [
      "From: Harbor and Pine <news@harborpine.example>",
      "Reply-To: help@harborpine.example",
      "Subject: Your October tasting box is reserved",
      "List-Unsubscribe: <https://harborpine.example/unsubscribe>",
      "List-Unsubscribe-Post: List-Unsubscribe=One-Click",
      "MIME-Version: 1.0",
      'Content-Type: multipart/alternative; boundary="hpbound"',
      "",
      "--hpbound",
      "Content-Type: text/plain; charset=utf-8",
      "",
      "Hello from Harbor and Pine.",
      "--hpbound",
      "Content-Type: text/html; charset=utf-8",
      "",
      "<!DOCTYPE html><html lang=\"en\"><body><p>Hello</p></body></html>",
      "--hpbound--",
      "",
    ].join("\n");
    const parsed = parseEml(eml);
    expect(parsed.html).toContain("<p>Hello</p>");
    expect(parsed.text).toContain("Hello from Harbor and Pine.");
    expect(parsed.headers["list-unsubscribe-post"]).toBe("List-Unsubscribe=One-Click");
  });

  it("expands directories and globs", () => {
    const dir = mkdtempSync(join(tmpdir(), "mail-gauge-"));
    writeFileSync(join(dir, "one.html"), "<html></html>");
    writeFileSync(join(dir, "two.html"), "<html></html>");
    writeFileSync(join(dir, "skip.txt"), "nope");
    expect(expandInputs([dir]).length).toBe(2);
    expect(expandInputs([join(dir, "*.html")]).length).toBe(2);
    const loaded = loadInput(join(dir, "one.html"));
    expect(loaded.kind).toBe("html");
  });

  it("escapes HTML report content", async () => {
    const result = await checkHtml(shell(`<p>Harbor and Pine packed the October tasting box.</p>`), {
      file: `report<script>alert(1)</script>.html`,
    });
    result.findings.push({
      ruleId: "img-alt",
      severity: "error",
      message: `Alt text <script>alert(1)</script>`,
      fix: `Use "safe" alt`,
      file: result.file,
      line: 1,
      column: 1,
    });
    const report = formatHtml([result]);
    expect(report).not.toContain("<script>alert(1)</script>");
    expect(report).toContain("&lt;script&gt;");
    expect(report).toContain("report&lt;script&gt;alert(1)&lt;/script&gt;.html");
  });

  it("treats IPv6 loopback, ULA, and mapped IPv4 as private", () => {
    expect(isPrivateHost("::1")).toBe(true);
    expect(isPrivateAddress("fc00::1")).toBe(true);
    expect(isPrivateAddress("fe80::1")).toBe(true);
    expect(isPrivateAddress("::ffff:127.0.0.1")).toBe(true);
    expect(isPrivateHost("harborpine.example")).toBe(false);
  });
});
