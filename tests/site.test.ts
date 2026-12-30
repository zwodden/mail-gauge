import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("PreMailCheck landing site", () => {
  it("links to the existing local checker and self-hosted fonts", () => {
    const page = readFileSync("site/index.html", "utf8");
    const styles = readFileSync("site/styles.css", "utf8");
    expect(page).toContain("PreMailCheck");
    expect(page).toContain("Early access");
    expect(readFileSync("playground/index.html", "utf8")).toContain("Early access");
    expect(page).toContain("Every campaign deserves a preflight.");
    expect(page).toContain('href="./check/"');
    expect(page).toContain("not an actual Outlook, Gmail or Apple Mail rendering test");
    expect(page).not.toMatch(/<script|google-analytics|gtag|fonts\.googleapis/i);
    expect(styles).toContain("#FAF9F6");
    expect(styles).toContain("Geist-Variable.woff2");
    expect(existsSync("playground/brand/Geist-Variable.woff2")).toBe(true);
    expect(existsSync("playground/brand/mark-light.svg")).toBe(true);
  });
});
