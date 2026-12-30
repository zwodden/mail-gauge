import type { CheckResult } from "../types.js";
import { MAIL_GAUGE_VERSION } from "../version.js";

export function formatJson(results: CheckResult[]): string {
  return `${JSON.stringify(
    {
      tool: "mail-gauge",
      version: MAIL_GAUGE_VERSION,
      results,
    },
    null,
    2,
  )}\n`;
}
