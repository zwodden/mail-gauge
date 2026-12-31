import { describe, expect, it } from "vitest";
import { buildShareSummary, shareSummaryForReport } from "../playground/share-report.js";
import { buildPdf } from "../playground/report-pdf.js";

describe("share-safe report projection", () => {
  it("preserves known rule evidence counts while removing source-derived content", async () => {
    const secret = "recipient@example.invalid?token=private-unique-value";
    const catalog = new Map([["link-https", {
      title: "HTTPS links", rationale: "Prefer HTTPS.", fix: "Use HTTPS.",
    }]]);
    const payload = {
      fileName: secret, date: "2026-12-30", version: "0.5.2", score: 70, grade: "C",
      passed: 10, issues: 2, skipped: 1,
      categories: [{ category: "Links", score: 70 }, { category: secret, score: 20 }],
      rules: [
        { ruleId: "link-https", severity: "warning", why: secret, fix: secret, occurrences: [{ line: 12, message: secret, snippet: secret }] },
        { ruleId: secret, severity: "error", occurrences: [{ line: 14, message: secret }] },
      ],
      topFixes: [{ ruleId: "link-https", fix: secret, points: 4 }],
      passedChecks: ["link-https", secret],
      inventory: { links: [{ url: secret }], images: [{ alt: secret }], subject: secret },
      compatibilityScope: secret, coverageRows: [["Private", secret]],
      result: { summary: { passed: false }, coverage: { notCovered: [secret], rulesSkipped: [{ id: "link-https", reason: secret }] } },
    };
    const summary = buildShareSummary(payload, catalog);
    expect(summary.schema).toBe("premailcheck-share-summary/v1");
    expect(summary.blocking).toBe(true);
    expect(summary.rules[0].occurrences).toEqual([{ line: 12, message: "Source evidence omitted" }]);
    expect(summary.rules[0].fix).toBe("Use HTTPS.");
    expect(summary.omittedRules).toBe(1);
    expect(summary.inventoryCounts).toEqual({ links: 1, images: 1 });
    expect(JSON.stringify(summary)).not.toContain(secret);
    const pdf = await buildPdf(shareSummaryForReport(summary)).text();
    expect(pdf).toContain("Share-safe email quality summary");
    expect(pdf).toContain("Skipped checks");
    expect(pdf).toContain("Source-specific reason omitted");
    expect(pdf).not.toContain(secret);
    expect(payload.fileName).toBe(secret);
  });
});
