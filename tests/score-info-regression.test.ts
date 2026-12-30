import { describe, expect, it } from "vitest";
import { scoreFindings } from "../src/report/score.js";
import type { Finding } from "../src/types.js";

describe("mixed-severity findings", () => {
  const findings = (severities: Finding["severity"][]): Finding[] =>
    severities.map((severity) => ({ ruleId: "example-rule", severity, message: "Example", fix: "Example", file: "email.html", line: 1, column: 1 }));
  it("does not charge info findings that share a rule with warnings or errors", () => {
    expect(scoreFindings(findings(["warning", "info", "info"]), new Map()).score).toBe(96);
    expect(scoreFindings(findings(["error", "info", "info"]), new Map()).score).toBe(88);
  });
  it("charges repeated errors and warnings by their own severity", () => {
    const result = scoreFindings(findings(["error", "warning"]), new Map());
    expect(result.impacts[0]?.points).toBe(12.8);
    expect(result.impacts[0]?.occurrences).toBe(2);
  });
});
