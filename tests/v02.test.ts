import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compareSourceAndReceived } from "../src/compare/received.js";
import { auditLocales } from "../src/locale/audit.js";
import { coverBranches } from "../src/templating/branches.js";
import { checkHtml } from "../src/engine.js";
import { weekdayMismatches } from "../src/brief/check.js";

describe("0.2 review features", () => {
  it("uses a fixed now for weekday checks", () => {
    expect(weekdayMismatches("Ships Friday, October 16, 2026", new Date("2026-10-10"))).toEqual([]);
    expect(weekdayMismatches("Ships Friday, October 15, 2026", new Date("2026-10-10")).length).toBe(1);
  });

  it("covers Liquid branches with generated scenarios", async () => {
    const report = await coverBranches("{% if vip %}VIP{% else %}Standard{% endif %}{% for item in items %}{{ item }}{% endfor %}");
    expect(report.branches.length).toBe(4);
    expect(report.branches.every((branch) => branch.covered)).toBe(true);
    expect(report.scenarios.length).toBe(4);
  });

  it("reports platform changes between source and received HTML", () => {
    const source = readFileSync("examples/compare/source.html", "utf8");
    const received = readFileSync("examples/compare/received.eml", "utf8");
    const changes = compareSourceAndReceived(source, received);
    expect(changes.some((change) => change.kind === "link")).toBe(true);
    expect(changes.some((change) => change.kind === "tag")).toBe(true);
    expect(changes.some((change) => change.message.includes("lead.FirstName"))).toBe(true);
  });

  it("does not infer a source link rewrite from unrelated received URLs", () => {
    const original = '<a href="https://example.com/offer">Offer</a><style>.x{color:red}</style>';
    const received = '<!-- <a href="https://example.com/offer">Fake</a>{{lead.Hidden}} --><a href="https://other.example/link">Other</a><a href="https://click.example/?url=https%3A%2F%2Fexample.com%2Foffer-extra">Wrong wrapper</a><style>.x{color:blue}</style>';
    const changes = compareSourceAndReceived(original, received);
    expect(changes.some((item) => item.message.includes("Source link is missing"))).toBe(true);
    expect(changes.some((item) => item.message.includes("Possible wrapped link"))).toBe(false);
    expect(changes.some((item) => item.message.includes("Received-only link"))).toBe(true);
    expect(changes.some((item) => item.kind === "css")).toBe(true);
    expect(changes.some((item) => item.message.includes("lead.Hidden"))).toBe(false);
    const exact = compareSourceAndReceived(original, '<a href="https://click.example/?url=https%3A%2F%2Fexample.com%2Foffer">Wrapper</a>');
    expect(exact.some((item) => item.message.includes("Possible wrapped link"))).toBe(true);
  });

  it("audits locale variants for leftover source copy and direction", () => {
    const issues = auditLocales([
      { file: "en.html", html: '<html lang="en"><body><p>Your October tasting box is reserved for $48.</p><a href="https://harborpine.example/notes">Notes</a></body></html>' },
      { file: "fr.html", html: '<html lang="fr"><body><p>Your October tasting box is reserved for $48.</p><p>Prix $40.</p><a href="https://harborpine.example/other">Notes</a></body></html>' },
      { file: "ar.html", html: '<html lang="ar"><body><p>تم الحجز مقابل $48.</p><a href="https://harborpine.example/notes">Notes</a></body></html>' },
    ], "en.html");
    expect(issues.some((issue) => issue.message.includes("Untranslated leftover"))).toBe(true);
    expect(issues.some((issue) => issue.message.includes("Missing link"))).toBe(true);
    expect(issues.some((issue) => issue.message.includes("differ"))).toBe(true);
    expect(issues.some((issue) => issue.message.includes('dir="rtl"'))).toBe(true);
  });

  it("does not mistake hidden text, comment markup or same-language copy for untranslated content", () => {
    const reference = '<html lang="en-US"><p>Original campaign sentence with a long offer description.</p><p>₹48</p><a href=https://example.com/offer>Offer</a></html>';
    const localized = '<html lang="fr"><!-- Original campaign sentence with a long offer description. <a href="https://fake.example"> --><script>Original campaign sentence with a long offer description.</script><p>Une offre en français.</p><p>₹480</p><a href="https://example.com/offer">Offre</a></html>';
    const findings = auditLocales([{file:"reference",html:reference},{file:"localized",html:localized}], "reference");
    expect(findings.some((item) => item.message.includes("Prices or numbers differ"))).toBe(true);
    expect(findings.some((item) => item.message.includes("Untranslated leftover"))).toBe(false);
    expect(findings.some((item) => item.message.includes("Missing link") || item.message.includes("Extra link"))).toBe(false);
    expect(auditLocales([{file:"reference",html:reference},{file:"localized",html:reference.replace("en-US","en-GB")}])).toHaveLength(0);
    expect(auditLocales([{file:"reference",html:reference},{file:"localized",html:'<!-- <html lang="ar" dir="rtl"> --><p>Text</p>'}]).some((item) => item.message.includes("missing html lang"))).toBe(true);
  });

  it("applies a declarative team policy", async () => {
    const result = await checkHtml('<!DOCTYPE html><html lang="en"><body><p>We guarantee delivery.</p><a href="https://offers.example.net/deal">Deal</a></body></html>', {
      scenarios: false,
      policy: { approvedDomains: ["harborpine.example"], bannedWords: ["guarantee"] },
    });
    expect(result.findings.some((finding) => finding.ruleId === "policy-approved-domain")).toBe(true);
    expect(result.findings.some((finding) => finding.ruleId === "policy-banned-word")).toBe(true);
  });

  it("does not count unconfigured policy fields as checked", async () => {
    const result = await checkHtml('<a href="https://example.com/?utm_medium=email">Open</a>', {
      scenarios: false, policy: { utm: { medium: "^email$" }, approvedDomains: [], bannedWords: [] },
    });
    expect(result.coverage.rulesRun).toContain("policy-utm");
    for (const id of ["policy-approved-domain", "policy-footer-link", "policy-banned-word"]) {
      expect(result.coverage.rulesRun).not.toContain(id);
      expect(result.coverage.rulesSkipped.find((item) => item.id === id)?.reason).toContain("not configured");
    }
  });

  it("skips synthetic profile checks for system-only tokens", async () => {
    const result = await checkHtml('<a href="{{system.unsubscribeLink}}">Opt out</a>', { scenarios: true });
    expect(result.coverage.rulesRun.some((id) => id.startsWith("template-scenario-"))).toBe(false);
    expect(result.coverage.rulesSkipped.filter((item) => item.id.startsWith("template-scenario-"))).toHaveLength(3);
  });

  it("ships a playground bundle that does not upload HTML", () => {
    const page = readFileSync("playground/index.html", "utf8");
    const bundle = readFileSync("playground/mail-gauge.js", "utf8");
    const app = readFileSync("playground/app.js", "utf8");
    expect(page).toMatch(/nothing uploaded/i);
    expect(page).toContain('sandbox=""');
    expect(page).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon/);
    expect(app).toContain("escapeHtml(rule.findings[0].message)");
    expect(readFileSync("src/preview/document.ts", "utf8")).toContain("Content-Security-Policy");
    expect(app).not.toMatch(/sendBeacon|XMLHttpRequest/);
    expect(bundle).toContain("checkHtml");
  });
});
