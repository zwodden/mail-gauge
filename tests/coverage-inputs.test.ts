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
