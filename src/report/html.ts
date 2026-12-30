import type { CheckResult } from "../types.js";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatHtml(results: CheckResult[]): string {
  const sections = results
    .map((result) => {
      const rows = result.findings
        .map(
          (finding) => `<tr class="${finding.severity}">
            <td>${escapeHtml(finding.severity)}</td>
            <td><code>${escapeHtml(finding.ruleId)}</code></td>
            <td>${finding.line}:${finding.column}</td>
            <td>${escapeHtml(finding.message)}<div class="fix">${escapeHtml(finding.fix)}</div></td>
          </tr>`,
        )
        .join("\n");
      return `<section>
        <h2>${escapeHtml(result.file)} <span class="${result.summary.passed ? "pass" : "fail"}">${result.summary.passed ? "PASS" : "FAIL"}</span></h2>
        <p>${result.summary.errors} errors, ${result.summary.warnings} warnings, ${result.summary.infos} info. HTML size ${result.htmlBytes} bytes.</p>
        <table>
          <thead><tr><th>Severity</th><th>Rule</th><th>Location</th><th>Finding</th></tr></thead>
          <tbody>${rows || `<tr><td colspan="4">No findings.</td></tr>`}</tbody>
        </table>
        <details>
          <summary>Coverage manifest</summary>
          <p>Rules run: ${result.coverage.rulesRun.length}. Skipped: ${result.coverage.rulesSkipped.length}.</p>
          <ul>${result.coverage.rulesSkipped.map((item) => `<li><code>${escapeHtml(item.id)}</code> — ${escapeHtml(item.reason)}</li>`).join("")}</ul>
          <p>Not covered: ${result.coverage.notCovered.map(escapeHtml).join("; ")}</p>
        </details>
      </section>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>PreMailCheck report</title>
  <style>
    body { font-family: Geist, "Segoe UI", system-ui, sans-serif; margin: 2rem auto; max-width: 70rem; padding: 0 1rem; color: #111827; background: #FAF9F6; }
    h1, h2 { font-weight: 600; letter-spacing: -0.02em; }
    table { border-collapse: collapse; width: 100%; background: white; }
    th, td { border: 1px solid #E5E5E0; padding: 0.5rem; vertical-align: top; text-align: left; }
    .error { background: #FEF2F2; }
    .warning { background: #FFFBEB; }
    .info { background: #F3F2EE; }
    .pass { color: #047857; }
    .fail { color: #B91C1C; }
    table { table-layout: fixed; overflow-wrap: anywhere; }
    th { background: #F3F2EE; }
    code { font-family: "Geist Mono", Consolas, monospace; }
    .fix { color: #57534E; margin-top: 0.25rem; }
  </style>
</head>
<body>
  <h1>PreMailCheck</h1>
  <p>Pre-send report. A pass means the enabled rules found no blocking issues. No checker catches every client or data condition.</p>
  ${sections}
</body>
</html>
`;
}
