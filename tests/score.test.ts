import { describe, expect, it } from "vitest";
import { checkHtml } from "../src/engine.js";
import { builtinRules } from "../src/rules/registry.js";
import { scoreFindings } from "../src/report/score.js";
import type { Finding } from "../src/types.js";

const catalog = new Map(builtinRules.map((rule) => [rule.meta.id, rule.meta]));

function finding(ruleId: string, severity: Finding["severity"], line: number): Finding {
  return { ruleId, severity, message: ruleId, fix: "Fix it.", file: "email.html", line, column: 1 };
}

describe("playground score", () => {
  it("does not reduce the score for info findings", () => {
    const scored = scoreFindings([finding("img-display-block", "info", 2), finding("content-subject", "info", 1)], catalog);
    expect(scored.score).toBe(100);
    expect(scored.grade).toBe("A");
  });

  it("charges repeated occurrences of one rule less than distinct problems", () => {
    const repeated = scoreFindings(
      Array.from({ length: 12 }, (_, index) => finding("a11y-contrast", "warning", index + 1)),
      catalog,
    );
    const distinct = scoreFindings(
      [
        finding("a11y-contrast", "warning", 1),
        finding("link-http", "warning", 2),
        finding("img-http", "warning", 3),
        finding("outlook-max-width", "warning", 4),
        finding("dark-prefers-scheme", "warning", 5),
        finding("responsive-fixed-width", "warning", 6),
      ],
      catalog,
    );
    expect(repeated.score).toBeGreaterThan(distinct.score);
    expect(repeated.score).toBeGreaterThan(80);
  });

  it("keeps a realistic marketing email with many contrast warnings in the middle of the range", async () => {
    const rows = Array.from(
      { length: 12 },
      (_, index) => `<p style="color:#b0b0b0;background:#ffffff;font-size:16px;">Contrast line ${index + 1} for the tasting box.</p>`,
    ).join("");
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>October tasting notes</title>
  <style>@media (prefers-color-scheme: dark) { body { background: #111111; } }</style>
</head>
<body style="margin:0;background:#ffffff;color:#1a1a1a;">
  <div class="preheader" style="display:none;">Your October tasting box ships Friday. See the roast notes and delivery window.</div>
  <table role="presentation" width="600"><tr><td style="color:#1a1a1a;background:#ffffff;font-size:16px;">
    <h1>Hello friend</h1>
    ${rows}
    <p>Harbor and Pine, 48 Harbor Lane, Portland, OR 97201</p>
    <a href="https://harborpine.example/notes">Read the roast notes</a>
    <a href="http://harborpine.example/offer">Offer</a>
    <a href="https://harborpine.example/unsubscribe">Unsubscribe</a>
  </td></tr></table>
</body>
</html>`;
    const result = await checkHtml(html, { scenarios: false, subject: "Your October tasting box is reserved" });
    const scored = scoreFindings(result.findings, catalog);
    expect(result.findings.filter((item) => item.ruleId === "a11y-contrast").length).toBeGreaterThanOrEqual(12);
    expect(scored.score).toBeGreaterThanOrEqual(55);
    expect(scored.score).toBeLessThanOrEqual(75);
  });
});
