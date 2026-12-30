import type { CheckResult } from "../types.js";

export function formatJson(results: CheckResult[]): string {
  return `${JSON.stringify(
    {
      tool: "mail-gauge",
      version: "0.1.0",
      results,
    },
    null,
    2,
  )}\n`;
}
