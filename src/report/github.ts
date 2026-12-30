import type { CheckResult } from "../types.js";

function escapeProperty(value: string): string {
  return value.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A").replace(/:/g, "%3A").replace(/,/g, "%2C");
}

export function formatGithub(results: CheckResult[]): string {
  const lines: string[] = [];
  for (const result of results) {
    for (const finding of result.findings) {
      const kind = finding.severity === "error" ? "error" : finding.severity === "warning" ? "warning" : "notice";
      lines.push(
        `::${kind} file=${escapeProperty(finding.file)},line=${finding.line},col=${finding.column},title=${escapeProperty(finding.ruleId)}::${finding.message} ${finding.fix}`,
      );
    }
  }
  return `${lines.join("\n")}${lines.length ? "\n" : ""}`;
}
