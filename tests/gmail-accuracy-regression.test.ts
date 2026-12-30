import { describe, expect, it } from "vitest";
import { findingsFor, shell } from "./helpers.js";

describe("Gmail selector and byte-boundary accuracy", () => {
  it("checks each attribute in a compound selector independently", async () => {
    expect(await findingsFor("gmail-unsupported-selector", shell("<p>Notes</p>", '[class~="good"][href]{color:red}'))).not.toEqual([]);
    expect(await findingsFor("gmail-unsupported-selector", shell("<p>Notes</p>", '.good{color:red}[class~="good"]{color:red}'))).toEqual([]);
    expect(await findingsFor("gmail-unsupported-selector", shell("<p>Notes</p>", '[data-ogsc] .good{color:red}'))).toEqual([]);
  });
  it("retains commas inside selector functions and distinguishes block-killing syntax", async () => {
    const findings = await findingsFor("gmail-unsupported-selector", shell("<p>Notes</p>", ':not(.a,.b){color:red}'));
    expect(findings.some((finding) => finding.message.includes("entire <style> block"))).toBe(true);
    const modified = await findingsFor("gmail-unsupported-selector", shell("<p>Notes</p>", '[class~="good" i]{color:red}'));
    expect(modified.some((finding) => finding.message.includes("entire <style> block"))).toBe(true);
  });
  it("counts Unicode code points as UTF-8, including supplementary characters", async () => {
    const html = "😀".repeat(20_000) + "\n" + "a".repeat(30_000);
    const findings = await findingsFor("gmail-clip-size", html);
    expect(findings[0]?.line).toBe(2);
  });
});
