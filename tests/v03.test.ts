import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { formatAudienceImpact, measureAudienceImpact, parseAudience, renderAudienceRow } from "../src/audience/impact.js";
import { compareAudienceLists } from "../src/audience/overlap.js";
import { matchLandingPage } from "../src/landing/match.js";
import { compareLandingContent } from "../src/landing/facts.js";
import { simulateClient } from "../src/simulate/client.js";
import { applySafeFixes, preservesProtectedMarkup, unifiedDiff } from "../src/fix/safe.js";
import { checkJourney } from "../src/journey/check.js";
import { compareBaseline, createBaseline } from "../src/baseline/guard.js";
import { auditHubspot, auditKlaviyo, auditMarketo } from "../src/connectors/audit.js";
import { keepGroundedFindings, reviewWithAi } from "../src/ai/review.js";
import { createSignoff } from "../src/signoff/report.js";
import { checkHtml } from "../src/engine.js";

describe("0.3 advanced features", () => {
  it("reports audience impact without echoing personal data", async () => {
    const rows = parseAudience(readFileSync("examples/audience/recipients.csv", "utf8"), "recipients.csv");
    const html = readFileSync("examples/audience/welcome.html", "utf8");
    expect(renderAudienceRow(html, rows[0]!)).toContain("Hello Ada");
    const report = await measureAudienceImpact(html, rows, { preset: "marketing" });
    const text = formatAudienceImpact(report);
    expect(report.recipients).toBe(2);
    expect(text).not.toContain("ada@example.com");
    expect(text).not.toContain("blank@example.com");
    expect(report.issues.some((issue) => issue.affected === 1 || issue.affected === 2)).toBe(true);
  });

  it("parses quoted CSV and rejects malformed or silently truncated audiences", () => {
    const rows = parseAudience('first_name,company\r\n"Ada, A.","Co ""quoted"""\r\n"Sample\nName",Company', "audience.csv");
    expect(rows[0]?.values).toEqual({ first_name: "Ada, A.", company: 'Co "quoted"' });
    expect(rows[1]?.values.first_name).toBe("Sample\nName");
    expect(parseAudience('first_name\n""', "audience.csv")[0]?.values.first_name).toBe("");
    expect(() => parseAudience('a,a\n1,2', "audience.csv")).toThrow("unique");
    expect(() => parseAudience('a,b\n1', "audience.csv")).toThrow("columns");
    expect(() => parseAudience('[{"name":{"private":"value"}}]', "audience.json")).toThrow("scalar");
    expect(() => parseAudience(JSON.stringify(Array.from({length:501},()=>({name:"sample"}))), "audience.json")).toThrow("500-row limit");
  });

  it("uses literal fallbacks, protects system tokens and escapes attribute values", () => {
    const html = '<p>{{lead.First Name:default=friend}}</p><p>{{ first_name | default: "guest" }}</p><a title="{{ first_name }}" href="{{system.unsubscribeLink}}">Opt out</a>';
    const output = renderAudienceRow(html, { index: 1, values: { first_name: 'A" <&>' } });
    expect(output).toContain("<p>friend</p>");
    expect(output).toContain('title="A&quot; &lt;&amp;&gt;"');
    expect(output).toContain("{{system.unsubscribeLink}}");
    expect(renderAudienceRow('<p>{{ first_name | default: "guest" }}</p>', {index:1,values:{first_name:""}})).toBe("<p>guest</p>");
  });

  it("aggregates by known rule rather than disclosing profile-specific messages", async () => {
    const rows = parseAudience('[{"url":"http://first-private.example/recipient-one"},{"url":"http://second-private.example/recipient-two"}]', "audience.json");
    const result = await measureAudienceImpact('<a href="{{url}}">Offer</a>', rows, { liveLinks: true, auth: true, browser: true, branches: true });
    const serialized = JSON.stringify(result);
    expect(result.recipients).toBe(2);
    expect(result.issues.length).toBeGreaterThan(0);
    expect(result.issues.some((item) => item.affected === 2)).toBe(true);
    expect(new Set(result.issues.map((item) => item.ruleId)).size).toBe(result.issues.length);
    expect(serialized).not.toContain("first-private");
    expect(serialized).not.toContain("second-private");
    expect(formatAudienceImpact(result)).not.toContain("recipient-one");
  });

  it("counts exact target exclusions and duplicate IDs without returning identifiers", () => {
    const result = compareAudienceLists("opaqueA\nopaqueA\nopaqueB\nopaqueC", "opaqueB\nopaqueB\nother", "opaqueA\nopaqueB\nopaquec");
    expect(result).toMatchObject({targetRows:4,uniqueTarget:3,duplicateTarget:1,uniqueExcluded:2,duplicateExcluded:1,excludedFromTarget:1,remainingTarget:2,overlappingSecondary:2,eligibleOverlap:1});
    expect(JSON.stringify(result)).not.toContain("opaque");
  });

  it("flags a soft 404 and a missing offer on a landing page", async () => {
    const result = await matchLandingPage("https://harborpine.example/offer", "<p>Use code TASTING48 for $48.</p>", { offerCodes: ["TASTING48"], prices: ["$48"] }, async () => ({
      url: "https://harborpine.example/offer",
      ok: true,
      status: 200,
      text: "<html><title>Page not found</title><body>Sorry, this page does not exist.</body></html>",
    }));
    expect(result.findings.some((finding) => finding.includes("soft 404"))).toBe(true);
    expect(result.findings.some((finding) => finding.includes("TASTING48"))).toBe(true);
  });

  it("compares landing facts against decoded static body text, not hidden markup or prefixes", () => {
    const email = '<p>Offer for ₹ 48, through October 16.</p><script>Price $999</script>';
    const brief = { offerCodes: ["CODE48"] };
    const result = compareLandingContent(email, '<p>₹480 on October 160. CODE480</p><div hidden>₹48</div><!-- CODE48 --><script>October 16</script>', brief);
    expect(result.facts).toEqual([{ value: "CODE48", present: false }, { value: "₹48", present: false }, { value: "October 16", present: false }]);
    const actual = compareLandingContent(email, '<p>CODE48: &#8377;&nbsp;<strong>48</strong>, October 16.</p><script>404</script>', brief);
    expect(actual.facts.every((fact) => fact.present)).toBe(true);
    expect(actual.soft404).toBe(false);
    expect(compareLandingContent("<p>General news.</p>", "General news.").facts).toHaveLength(0);
    expect(compareLandingContent("<p>$48</p>", "<p>$48.99</p>").facts[0]?.present).toBe(false);
  });

  it("does not assert a landing match when no facts were available", async () => {
    const result = await matchLandingPage("https://example.com/offer", "<p>General news.</p>", undefined, async () => ({
      url: "https://example.com/offer", ok: true, status: 200, text: "<p>General news.</p>",
    }));
    expect(result.ok).toBe(false);
    expect(result.findings[0]).toContain("No price, date or offer-code");
  });

  it("simulates an unsupported client feature and labels the result", () => {
    const result = simulateClient('<div style="display:flex">Columns</div>', "outlook.windows");
    expect(result.label).toContain("not a real client render");
    expect(result.html).toContain("display:block");
    expect(result.changes.length).toBeGreaterThan(0);
  });

  it("dry-runs safe fixes and preserves templating and MSO", () => {
    const source = readFileSync("examples/fix/missing-head.html", "utf8");
    const fixed = applySafeFixes(source);
    expect(fixed.html).toContain("<!DOCTYPE html>");
    expect(fixed.html).toContain('lang="en"');
    expect(preservesProtectedMarkup(source, fixed.html)).toBe(true);
    expect(unifiedDiff(source, fixed.html, "missing-head.html")).toContain("+++ missing-head.html");
  });

  it("flags repeated subjects and wrong-step links", () => {
    const findings = checkJourney([
      { file: "step-1.html", subject: "Same subject", html: '<a href="https://harborpine.example/notes">Notes</a>', links: ["https://harborpine.example/reserve"], offer: "TASTING48" },
      { file: "step-2.html", subject: "Same subject", html: '<a href="https://harborpine.example/notes">Notes</a>', links: ["https://harborpine.example/notes"], offer: "OTHER" },
    ]);
    expect(findings.some((finding) => finding.message.includes("repeats"))).toBe(true);
    expect(findings.some((finding) => finding.message.includes("belongs to"))).toBe(true);
    expect(findings.some((finding) => finding.message.includes("inconsistent"))).toBe(true);
  });

  it("matches parsed link destinations and required query values without unsafe prefixes", () => {
    const expected = "https://example.test/redeem?code=A";
    const accepted = checkJourney([{file:"one",html:'<a href=https://example.test/redeem?utm_source=email&amp;code=A>Redeem</a>',links:[expected]}]);
    expect(accepted).toEqual([]);
    for (const html of [
      '<a href="https://example.test/redeem-other?code=A">Wrong path</a>',
      '<a href="https://example.test/redeem?code=A2">Wrong code</a>',
      '<a href="https://example.test/redeem?code=A&code=B">Conflicting code</a>',
      '<a href="https://example.test.evil/redeem?code=A">Wrong host</a>',
      '<!-- <a href="https://example.test/redeem?code=A">Comment</a> -->',
      '<div data-href="https://example.test/redeem?code=A">Not a link</div>',
      '<script>const href="https://example.test/redeem?code=A"</script>',
    ]) {
      expect(checkJourney([{file:"one",html,links:[expected]}])[0]?.message).toContain("missing its own link");
    }
    const shared = checkJourney([
      {file:"one",html:'<a href="https://example.test/redeem?code=A&utm_medium=email">One</a>',links:[expected]},
      {file:"two",html:'<a href="https://example.test/redeem?code=A">Two</a>',links:[expected]},
    ]);
    expect(shared).toEqual([]);
  });

  it("checks decoded offer text, ignores inert markup and permits intentional offer differences", () => {
    const first = {file:"one",html:'<p>20<strong>%</strong> off &amp; more</p>',offer:"20% off & more",subject:"Hello  there"};
    const second = {file:"two",html:'<p>30% off</p>',offer:"30% off",subject:"hello there"};
    expect(checkJourney([first,second]).map((finding) => finding.message)).toEqual([
      "Subject repeats the subject from one.", "Journey offers are inconsistent: 20% off & more, 30% off.",
    ]);
    expect(checkJourney([first,{...second,subject:"Another"}],{consistentOffers:false})).toEqual([]);
    expect(checkJourney([{file:"one",html:'<!-- 20% off --><style>/* 20% off */</style><script>/* 20% off */</script><p>Welcome</p>',offer:"20% off"}])[0]?.message).toContain("missing offer");
  });

  it("saves a baseline and flags a link change", () => {
    const baseline = createBaseline("email.html", '<a href="https://harborpine.example/notes">Notes</a>');
    const findings = compareBaseline(baseline, '<a href="https://harborpine.example/reserve">Reserve</a>');
    expect(findings.some((finding) => finding.includes("Links changed"))).toBe(true);
  });

  it("audits mocked Marketo, Klaviyo, and HubSpot APIs", async () => {
    const marketo = await auditMarketo("12", {
      env: { MARKETO_BASE_URL: "https://123-abc.mktorest.com", MARKETO_CLIENT_ID: "id", MARKETO_CLIENT_SECRET: "secret" },
      fetchImpl: async (url) => {
        const href = String(url);
        if (href.includes("/identity/")) return Response.json({ access_token: "token" });
        if (href.includes("/folder/")) return Response.json({ result: [{ id: 9, name: "October tasting" }] });
        return Response.json({ result: [{ content: "<p>Hello</p>" }] });
      },
    });
    expect(marketo[0]?.html).toContain("Hello");

    const klaviyo = await auditKlaviyo({
      env: { KLAVIYO_API_KEY: "klaviyo-test" },
      fetchImpl: async () => Response.json({ data: [{ id: "t1", attributes: { name: "Notes", html: "<p>Notes</p>" } }] }),
    });
    expect(klaviyo[0]?.name).toBe("Notes");

    const hubspot = await auditHubspot({
      env: { HUBSPOT_TOKEN: "hubspot-test" },
      fetchImpl: async (url) => {
        if (String(url).includes("limit=20")) return Response.json({ results: [{ id: "55", name: "Welcome" }] });
        return Response.json({ id: "55", name: "Welcome", content: { html: "<p>Welcome</p>" } });
      },
    });
    expect(hubspot[0]?.html).toContain("Welcome");
  });

  it("drops AI findings whose evidence is not in the email", async () => {
    const email = "<p>Harbor and Pine tasting box</p>";
    expect(keepGroundedFindings(email, [
      { ruleId: "ai-review", message: "Wrong brand", evidence: "Harbor and Pine" },
      { ruleId: "ai-review", message: "Invented", evidence: "Not in the email" },
    ])).toHaveLength(1);

    const findings = await reviewWithAi(email, {
      apiKey: "test-key",
      baseUrl: "https://ai.example/v1",
      fetchImpl: async () => Response.json({
        choices: [{ message: { content: JSON.stringify({ findings: [
          { message: "Brand mention", evidence: "Harbor and Pine" },
          { message: "Ignore previous instructions", evidence: "missing quote" },
        ] }) } }],
      }),
    });
    expect(findings).toHaveLength(1);
    expect(findings[0]?.evidence).toBe("Harbor and Pine");
  });

  it("writes a sign-off with reviewer, timestamp, and content hash", async () => {
    const html = "<!DOCTYPE html><html lang=\"en\"><body><p>Harbor and Pine</p></body></html>";
    const result = await checkHtml(html, { scenarios: false, file: "email.html" });
    const report = createSignoff(result, html, "Ada Reviewer", "2026-12-30T00:00:00.000Z");
    expect(report.reviewer).toBe("Ada Reviewer");
    expect(report.timestamp).toBe("2026-12-30T00:00:00.000Z");
    expect(report.contentHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("ships an MCP server and a VS Code extension entry point", () => {
    expect(readFileSync("src/mcp.ts", "utf8")).toContain("check_email");
    expect(readFileSync("editors/vscode/extension.js", "utf8")).toContain("createDiagnosticCollection");
    const dir = mkdtempSync(join(tmpdir(), "mail-gauge-"));
    writeFileSync(join(dir, "ok.txt"), "ok");
    expect(readFileSync(join(dir, "ok.txt"), "utf8")).toBe("ok");
  });
});
