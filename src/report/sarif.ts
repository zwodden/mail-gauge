import type { CheckResult } from "../types.js";
import { builtinRules } from "../rules/registry.js";
import { MAIL_GAUGE_VERSION } from "../version.js";

export function formatSarif(results: CheckResult[]): string {
  const rules = builtinRules.map((rule) => ({
    id: rule.meta.id,
    name: rule.meta.title,
    shortDescription: { text: rule.meta.summary },
    fullDescription: { text: rule.meta.rationale },
    help: { text: rule.meta.fix },
    defaultConfiguration: {
      level: rule.meta.severity === "error" ? "error" : rule.meta.severity === "warning" ? "warning" : "note",
    },
  }));

  const sarif = {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "Mail Gauge",
            informationUri: "https://github.com/zwodden/premailcheck",
            version: MAIL_GAUGE_VERSION,
            rules,
          },
        },
        results: results.flatMap((result) =>
          result.findings.map((finding) => ({
            ruleId: finding.ruleId,
            level: finding.severity === "error" ? "error" : finding.severity === "warning" ? "warning" : "note",
            message: { text: `${finding.message} ${finding.fix}` },
            locations: [
              {
                physicalLocation: {
                  artifactLocation: { uri: finding.file },
                  region: {
                    startLine: finding.line,
                    startColumn: finding.column,
                    endLine: finding.endLine,
                    endColumn: finding.endColumn,
                  },
                },
              },
            ],
          })),
        ),
      },
    ],
  };

  return `${JSON.stringify(sarif, null, 2)}\n`;
}
