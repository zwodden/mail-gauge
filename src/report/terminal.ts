import pc from "picocolors";
import type { CheckResult } from "../types.js";

function colorFor(severity: string): (text: string) => string {
  if (severity === "error") return pc.red;
  if (severity === "warning") return pc.yellow;
  return pc.cyan;
}

export function formatTerminal(results: CheckResult[], options: { quiet?: boolean; coverage?: boolean } = {}): string {
  const lines: string[] = [];
  for (const result of results) {
    lines.push(pc.bold(result.file));
    if (result.findings.length === 0) {
      lines.push(pc.green("  No findings."));
    }
    for (const finding of result.findings) {
      const paint = colorFor(finding.severity);
      const loc = `${finding.line}:${finding.column}`;
      const scenario = finding.scenario ? ` scenario=${finding.scenario}` : "";
      lines.push(
        `  ${loc.padEnd(8)} ${paint(finding.severity.padEnd(7))} ${finding.message} ${pc.dim(`[${finding.ruleId}]`)}${scenario}`,
      );
      if (!options.quiet) {
        lines.push(`           ${pc.dim(finding.fix)}`);
      }
    }
    const { errors, warnings, infos } = result.summary;
    const verdict = result.summary.passed ? pc.green("PASS") : pc.red("FAIL");
    lines.push(`  ${verdict}  ${errors} error(s), ${warnings} warning(s), ${infos} info`);
    if (options.coverage) {
      lines.push(`  Coverage: ${result.coverage.rulesRun.length} rules run, ${result.coverage.rulesSkipped.length} skipped`);
      for (const { id, reason } of result.coverage.rulesSkipped) lines.push(`    Skipped ${id}: ${reason}`);
      lines.push(`  ESP syntax: ${result.detectedEsp.join(", ") || "none detected"}`);
      lines.push(`  Not covered: ${result.coverage.notCovered.join("; ")}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}
