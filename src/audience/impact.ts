import { checkHtml } from "../engine.js";
import type { CheckOptions, Finding } from "../types.js";

export interface AudienceRow {
  index: number;
  values: Record<string, string>;
}

export interface AudienceImpact {
  recipients: number;
  issues: Array<{ ruleId: string; message: string; affected: number; share: number }>;
}

const MAX_AUDIENCE = 500;

export function parseAudience(raw: string, filename: string): AudienceRow[] {
  const trimmed = raw.trim();
  if (filename.endsWith(".json") || trimmed.startsWith("[") || trimmed.startsWith("{")) {
    const parsed = JSON.parse(trimmed) as unknown;
    const rows = Array.isArray(parsed) ? parsed : (parsed as { recipients?: unknown[] }).recipients;
    if (!Array.isArray(rows)) {
      throw new Error("Audience JSON must be an array or an object with a recipients array.");
    }
    return rows.slice(0, MAX_AUDIENCE).map((row, index) => ({
      index: index + 1,
      values: Object.fromEntries(Object.entries(row as Record<string, unknown>).map(([key, value]) => [key, String(value ?? "")])),
    }));
  }
  const lines = trimmed.split(/\r?\n/).filter(Boolean);
  const headers = splitCsv(lines[0] ?? "");
  return lines.slice(1, MAX_AUDIENCE + 1).map((line, index) => {
    const cells = splitCsv(line);
    const values: Record<string, string> = {};
    headers.forEach((header, cell) => {
      values[header] = cells[cell] ?? "";
    });
    return { index: index + 1, values };
  });
}

function splitCsv(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i]!;
    if (char === '"') {
      quoted = !quoted;
      continue;
    }
    if (char === "," && !quoted) {
      cells.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current);
  return cells.map((cell) => cell.trim());
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function renderAudienceRow(html: string, row: AudienceRow): string {
  return html.replace(/\{\{\s*([^}|]+?)(?:\s*\|\s*default:\s*["'][^"']*["'])?\s*\}\}|\{\{\s*((?:lead|contact)\.[^}:]+)(?::default=[^}]+)?\s*\}\}/gi, (raw, liquidName: string | undefined, dotted: string | undefined) => {
    const key = (liquidName ?? dotted ?? "").trim();
    const short = key.includes(".") ? key.split(".").slice(1).join(".") : key;
    const value = row.values[key] ?? row.values[short] ?? row.values[short.replace(/\s+/g, "")] ?? "";
    return escapeHtml(value);
  });
}

function findingKey(finding: Finding): string {
  return `${finding.ruleId}\n${finding.message.replace(/\brow\s+\d+\b/gi, "row")}`;
}

export async function measureAudienceImpact(
  html: string,
  rows: AudienceRow[],
  options: CheckOptions = {},
): Promise<AudienceImpact> {
  const counts = new Map<string, { ruleId: string; message: string; affected: number }>();
  for (const row of rows) {
    const rendered = renderAudienceRow(html, row);
    const result = await checkHtml(rendered, { ...options, scenarios: false, file: options.file ?? "audience.html" });
    const seen = new Set<string>();
    if (/Hello\s*,/.test(rendered) || /Hi\s*,/.test(rendered)) {
      const key = "audience-empty-personalization\nRendered greeting is missing the recipient value.";
      seen.add(key);
      const current = counts.get(key) ?? {
        ruleId: "audience-empty-personalization",
        message: "Rendered greeting is missing the recipient value.",
        affected: 0,
      };
      current.affected += 1;
      counts.set(key, current);
    }
    for (const finding of result.findings) {
      const key = findingKey(finding);
      if (seen.has(key)) continue;
      seen.add(key);
      const current = counts.get(key) ?? { ruleId: finding.ruleId, message: finding.message, affected: 0 };
      current.affected += 1;
      counts.set(key, current);
    }
  }
  const recipients = rows.length;
  return {
    recipients,
    issues: [...counts.values()]
      .map((issue) => ({ ...issue, share: recipients === 0 ? 0 : issue.affected / recipients }))
      .sort((a, b) => b.affected - a.affected || a.ruleId.localeCompare(b.ruleId)),
  };
}

export function formatAudienceImpact(report: AudienceImpact): string {
  const lines = [`Audience impact: ${report.recipients} recipient(s). Personal data is omitted.`];
  if (report.issues.length === 0) {
    lines.push("No findings.");
  }
  for (const issue of report.issues) {
    const percent = Math.round(issue.share * 100);
    lines.push(`${percent}% (${issue.affected}/${report.recipients}) ${issue.ruleId}: ${issue.message}`);
  }
  return `${lines.join("\n")}\n`;
}
