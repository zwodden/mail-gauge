import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildPdf } from "../playground/report-pdf.js";

describe("playground assets", () => {
  it("ships a redesigned static page with report controls", () => {
    const page = readFileSync("playground/index.html", "utf8");
    const app = readFileSync("playground/app.js", "utf8");
    const css = readFileSync("playground/styles.css", "utf8");
    expect(page).toContain("PreMailCheck");
    expect(page).toContain("Export PDF");
    expect(page).toContain("Export JSON");
    expect(page).toContain("Export HTML");
    expect(page).toContain('id="subject"');
    expect(page).toContain('id="preheader"');
    expect(page).toContain("Runs in your browser, nothing uploaded");
    expect(page).not.toMatch(/google-analytics|gtag|segment\.com|plausible/i);
    expect(app).toContain("filter-severity");
    expect(app).toContain("filter-category");
    expect(app).toContain("filter-search");
    expect(app).toContain("buildPdf");
    expect(app).toContain("collectInventory");
    expect(page).toContain("Inventory");
    expect(css).toContain("height: 360px");
    expect(css).toContain("prefers-color-scheme: dark");
    expect(css).toContain("@media print");
  });

  it("builds a client-side PDF with summary and findings", async () => {
    const blob = buildPdf({
      fileName: "welcome.html",
      date: "2026-12-30",
      version: "0.5.2",
      score: 88,
      grade: "B",
      passed: 110,
      issues: 1,
      skipped: 20,
      categories: [{ category: "Links", score: 96 }],
      topFixes: [{ ruleId: "img-src-unencoded", fix: "Percent-encode the URL.", points: 4 }],
      rules: [
        {
          ruleId: "img-src-unencoded",
          severity: "warning",
          why: "A raw parenthesis can break the URL.",
          fix: "Percent-encode the URL.",
          occurrences: [{ line: 12, snippet: '<img src="https://cdn.example/hero (final).png">', message: "unencoded" }],
        },
      ],
      passedChecks: ["html-lang"],
      coverageRows: [["Received message headers", "Not supplied"]],
      result: { coverage: { notCovered: ["Actual email-client rendering"], rulesSkipped: [{ id: "auth-results", reason: "Header not supplied" }] } },
      inventory: {
        links: [{ line: 4, type: "web", passed: true, url: "https://harborpine.example/notes" }],
        images: [],
        content: { wordCount: 40, sizeKb: 4, gmailClipping: "ok" },
        utm: { unique: { utm_campaign: ["october"] } },
      },
    });
    const text = await blob.text();
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("Evidence and coverage");
    expect(text).toContain("Received message headers: Not supplied");
    expect(text).toContain("Skipped checks");
    expect(text).toContain("auth-results: Header not supplied");
    expect(text).toContain("Not covered: Actual email-client rendering");
    expect(text).toContain("Line 12: unencoded");
    expect(text).toContain("PreMailCheck");
    expect(text).toContain("welcome.html");
    expect(text).toContain("img-src-unencoded");
    expect(text).toContain("Inventory");
    expect(text).toContain("%%EOF");
  });
});

describe("PDF text boundaries", () => {
  it("wraps wide ASCII and preserves non-ASCII code points explicitly", async () => {
    const wide = "W".repeat(120);
    const report = {
      fileName: "தமிழ் हिन्दी 日本語 🙂.html", date: "2026-12-31", version: "0.6.0",
      score: 80, grade: "B", passed: 0, issues: 1, skipped: 0,
      rules: [{ ruleId: "example", severity: "warning", occurrences: [{ line: 1, message: wide }] }],
      passedChecks: [],
    };
    const text = await buildPdf(report).text();
    expect(text).toContain("[U+0BA4]");
    expect(text).toContain("[U+0939]");
    expect(text).toContain("[U+65E5]");
    expect(text).toContain("[U+1F642]");
    expect(text).toContain("code-point markers");
    const chunks = [...text.matchAll(/\((W+)\) Tj/g)].map((match) => match[1]);
    expect(chunks.join("")).toBe(wide);
    expect(Math.max(...chunks.map((chunk) => chunk.length))).toBeLessThanOrEqual(51);
  });
});
