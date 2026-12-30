import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildPdf } from "../playground/report-pdf.js";

describe("playground assets", () => {
  it("ships a redesigned static page with report controls", () => {
    const page = readFileSync("playground/index.html", "utf8");
    const app = readFileSync("playground/app.js", "utf8");
    const css = readFileSync("playground/styles.css", "utf8");
    expect(page).toContain("Mail Gauge");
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
    expect(css).toContain("prefers-color-scheme: dark");
    expect(css).toContain("@media print");
  });

  it("builds a client-side PDF with summary and findings", async () => {
    const blob = buildPdf({
      fileName: "welcome.html",
      date: "2026-12-30",
      version: "0.5.1",
      score: 88,
      errors: 0,
      warnings: 1,
      infos: 2,
      groups: [
        {
          label: "Images",
          findings: [
            {
              severity: "warning",
              ruleId: "img-src-unencoded",
              line: 12,
              message: "Image URL contains unencoded parentheses",
              snippet: '<img src="https://cdn.example/hero (final).png">',
              why: "A raw parenthesis can break the URL.",
              fix: "Percent-encode the URL.",
            },
          ],
        },
      ],
    });
    const text = await blob.text();
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("Mail Gauge");
    expect(text).toContain("welcome.html");
    expect(text).toContain("img-src-unencoded");
    expect(text).toContain("%%EOF");
  });
});
