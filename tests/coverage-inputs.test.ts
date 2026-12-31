import { expect, it } from "vitest";
import { checkHtml } from "../src/engine.js";
import { authenticateDomain } from "../src/auth/check.js";
import { shell } from "./helpers.js";

it("skips evidence-dependent checks without silently passing them", async () => {
  const html = shell("<p>Note</p>");
  const result = await checkHtml(html, { scenarios: true });
  for (const id of ["plaintext-empty", "plaintext-links", "content-subject", "spam-all-caps-subject", "template-scenario-empty"]) {
    expect(result.coverage.rulesRun).not.toContain(id);
    expect(result.coverage.rulesSkipped.some((item) => item.id === id && item.reason)).toBe(true);
  }
  expect(result.coverage.rulesRun).toContain("plaintext-missing");
  const empty = await checkHtml(html, { subject: "", text: "" });
  expect(empty.coverage.rulesRun).toContain("content-subject");
  expect(empty.coverage.rulesRun).toContain("plaintext-empty");
});

it("separates record lookups from message checks and transient DNS errors", async () => {
  const authSummary = await authenticateDomain("seed.example", async () => { throw new Error("temporary resolver outage"); });
  expect(authSummary.dmarc?.result).toBe("temperror");
  const result = await checkHtml(shell("<p>Note</p>"), { auth: true, authSummary });
  expect(result.coverage.rulesRun).not.toContain("auth-dkim");
  expect(result.coverage.rulesRun).not.toContain("auth-alignment");
  expect(result.findings.find((item) => item.ruleId === "auth-dmarc")?.severity).toBe("warning");
});

it("distinguishes missing headers, quoted comments and real failures", async () => {
  const html = shell("<p>Note</p>");
  const result = await checkHtml(html, { kind: "eml", headers: {} });
  expect(result.coverage.rulesRun).not.toContain("auth-results");
  expect(result.coverage.rulesRun).not.toContain("eml-one-click");
  const check = async (line: string) => (await checkHtml(html, { kind: "eml", headers: { "authentication-results": line } }))
    .findings.filter((item) => item.ruleId === "auth-results");
  expect(await check("mx.seed.example; spf=pass (dkim=fail)")).toEqual([]);
  const findings = await check("mx.seed.example; spf = fail smtp.mailfrom=private@seed.example");
  expect(findings[0]?.message).toContain("spf=fail");
  expect(findings[0]?.message).not.toContain("private@");
});

it("only reports platform and Marketo checks as run when applicable", async () => {
  const html = shell("<p>Note</p>");
  const plain = await checkHtml(html);
  for (const id of ["platform-eloqua-syntax", "platform-sfmc-footer", "platform-hubspot-required", "platform-braze-syntax", "platform-klaviyo-unsubscribe", "platform-iterable-unsubscribe", "platform-pardot-hml", "marketo-element-id", "marketo-container", "marketo-module", "marketo-variable", "marketo-token-default"]) {
    expect(plain.coverage.rulesRun).not.toContain(id);
    expect(plain.coverage.rulesSkipped.some((item) => item.id === id && item.reason)).toBe(true);
  }
  const selected = await checkHtml(html, { esp: "hubspot" });
  expect(selected.coverage.rulesRun).toContain("platform-hubspot-required");
  expect(selected.findings.some((item) => item.ruleId === "platform-hubspot-required")).toBe(true);
  const detected = await checkHtml(shell('<span class="eloquaemail"></span>'), { esp: "hubspot" });
  expect(detected.coverage.rulesRun).toContain("platform-eloqua-syntax");
  expect(detected.findings.some((item) => item.ruleId === "platform-eloqua-syntax")).toBe(true);
  const token = await checkHtml(shell("<p>{{lead.First Name}}</p>"));
  expect(token.coverage.rulesRun).toContain("marketo-token-default");
  expect(token.coverage.rulesRun).not.toContain("marketo-element-id");
  expect(token.findings.some((item) => item.ruleId === "marketo-token-default")).toBe(true);
});

it("reports compatibility evidence for selected clients and skips unsupported scope", async () => {
  const html = shell('<div style="display:flex">Hello</div>');
  const classic = await checkHtml(html, { clients: ["outlook.windows"], compat: "critical" });
  const flex = classic.findings.find((finding) => finding.ruleId === "compat-unsupported" && /flex/i.test(finding.message));
  expect(flex?.clients).toEqual(["outlook.windows"]);
  const apple = await checkHtml(html, { clients: ["apple-mail.macos"], compat: "critical" });
  expect(apple.findings.some((finding) => finding.ruleId === "compat-unsupported" && /flex/i.test(finding.message))).toBe(false);
  expect(apple.coverage.clients).toEqual(["apple-mail.macos"]);
  for (const clients of [[], ["unknown.client"], ["outlook.windows.extra"]]) {
    const result = await checkHtml(html, { clients });
    expect(result.coverage.rulesRun).not.toContain("compat-unsupported");
    expect(result.coverage.rulesSkipped.find((item) => item.id === "compat-unsupported")?.reason).toMatch(/no (target|selected) clients/);
    expect(result.coverage.rulesRun).toContain("outlook-border-radius");
  }
  const mixed = await checkHtml(html, { clients: ["unknown.client", "outlook.windows"] });
  expect(mixed.coverage.notCovered).toContain("One or more configured clients have no recognized support data in the bundled compatibility snapshot");
  expect(mixed.findings.find((finding) => finding.ruleId === "compat-unsupported" && /flex/i.test(finding.message))?.clients).toEqual(["outlook.windows"]);
  const off = await checkHtml(html, { compat: "off" });
  expect(off.coverage.rulesSkipped.find((item) => item.id === "compat-unsupported")?.reason).toBe("compatibility checks disabled");
});
