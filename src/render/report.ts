import { basename } from "node:path";
import type { RenderReport } from "./types.js";

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function formatRenderJson(report: RenderReport): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

export function formatRenderHtml(report: RenderReport): string {
  const cards = report.shots
    .map((shot) => {
      const image = shot.path ? `<img src="${encodeURIComponent(basename(shot.path))}" alt="${escapeHtml(shot.client)} ${escapeHtml(shot.variant)}">` : "<p>No screenshot.</p>";
      const findings = shot.findings
        .map((finding) => `<li>${escapeHtml(finding.severity)} ${escapeHtml(finding.ruleId)}: ${escapeHtml(finding.message)}</li>`)
        .join("");
      const diff = shot.diffRatio === undefined ? "" : `<p>PNG file byte difference versus the first client: ${(shot.diffRatio * 100).toFixed(2)}%.</p>`;
      const baseline = shot.baselineRatio === undefined ? "" : `<p>Difference versus baseline: ${(shot.baselineRatio * 100).toFixed(2)}%.</p>`;
      return `<article>
        <h2>${escapeHtml(shot.client)} · ${escapeHtml(shot.variant)} · ${escapeHtml(shot.scheme)}</h2>
        <p>${escapeHtml(shot.status)}: ${escapeHtml(shot.detail)}</p>
        ${image}
        ${diff}
        ${baseline}
        <ul>${findings || "<li>No findings.</li>"}</ul>
      </article>`;
    })
    .join("\n");
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>PreMailCheck render report</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px/1.6 Geist,"Segoe UI",system-ui,sans-serif;background:#FAF9F6;color:#111827;max-width:70rem;margin:auto;padding:1rem}article{background:#FFFFFF;border:1px solid #E5E5E0;border-radius:10px;padding:1rem;margin:1rem 0}img{max-width:100%;height:auto}h1,h2{font-weight:600;letter-spacing:-.02em}</style></head>
<body>
  <h1>PreMailCheck render report</h1>
  <p>${escapeHtml(report.disclaimer)}</p>
  <p>${escapeHtml(report.file)}</p>
  ${cards}
</body>
</html>
`;
}
