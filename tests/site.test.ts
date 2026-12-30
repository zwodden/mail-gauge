import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("PreMailCheck unified website", () => {
  it("contains the marketing introduction and local checker on one page", () => {
    const page = readFileSync("playground/index.html", "utf8");
    const styles = readFileSync("playground/styles.css", "utf8");
    expect(page).toContain("PreMailCheck");
    expect(page).toContain("Early access");
    expect(page).toContain("Every campaign deserves a preflight.");
    expect(page).toContain("Catch campaign mistakes before you send.");
    expect(page).toContain('id="run"');
    expect(page).toContain('id="toggle-nav"');
    expect(page).toContain('id="edit-source"');
    expect(existsSync("playground/brand/favicon.svg")).toBe(true);
    expect(existsSync("playground/brand/premailcheck-tokens.css")).toBe(true);
    expect(page).toContain("not a real email-client render");
    expect(page).not.toMatch(/github\.com\/zwodden\/mail-gauge|Mail Gauge|href="\.\/check\/|google-analytics|gtag|fonts\.googleapis/i);
    expect(styles).toContain("#FAF9F6");
    expect(styles).toContain("Geist-Variable.woff2");
    expect(existsSync("playground/brand/Geist-Variable.woff2")).toBe(true);
    expect(existsSync("playground/brand/mark-light.svg")).toBe(true);
    expect(readFileSync(".github/workflows/pages.yml", "utf8")).toContain("path: site-dist");
  });
});
