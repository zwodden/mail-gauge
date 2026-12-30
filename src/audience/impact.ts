import { checkHtml } from "../engine.js";
import { builtinRules } from "../rules/registry.js";
import { assertInputSize } from "../limits.js";
import { isPersonalizationField, scanTemplates } from "../templating/scan.js";
import type { CheckOptions } from "../types.js";

export interface AudienceRow {
  index: number;
  values: Record<string, string>;
}

export interface AudienceImpact {
  recipients: number;
  issues: Array<{ ruleId: string; message: string; affected: number; share: number }>;
}

export const MAX_AUDIENCE = 500;
const MAX_AUDIENCE_BYTES = 500_000;
const catalog = new Map(builtinRules.map((rule) => [rule.meta.id, rule.meta.title]));

function normalizedRow(row: unknown, index: number): AudienceRow {
  if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error("Each audience row must be a JSON object.");
  const entries = Object.entries(row);
  if (entries.some(([, value]) => value !== null && !["string", "number", "boolean"].includes(typeof value))) {
    throw new Error("Audience values must be scalar strings, numbers, booleans or null.");
  }
  return { index: index + 1, values: Object.fromEntries(entries.map(([key, value]) => [key, String(value ?? "")])) };
}

/** CSV parser supporting quoted commas, escaped quotes, CRLF and quoted newlines. */
function csvRows(raw: string): string[][] {
  const rows: string[][] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let afterQuote = false;
  let rowHasQuotedField = false;
  function endCell() { cells.push(cell.trim()); cell = ""; afterQuote = false; }
  function endRow() {
    endCell();
    if (cells.length > 1 || cells[0] || rowHasQuotedField) rows.push(cells);
    cells = [];
    rowHasQuotedField = false;
    if (rows.length > MAX_AUDIENCE + 1) throw new Error("Audience exceeds the 500-row limit.");
  }
  for (let i = 0; i < raw.length; i++) {
    const char = raw[i]!;
    if (quoted) {
      if (char === '"') {
        if (raw[i + 1] === '"') { cell += '"'; i++; }
        else { quoted = false; afterQuote = true; }
      } else cell += char;
      continue;
    }
    if (char === ",") { endCell(); continue; }
    if (char === "\n" || char === "\r") {
      if (char === "\r" && raw[i + 1] === "\n") i++;
      endRow();
      continue;
    }
    if (afterQuote) {
      if (!/\s/.test(char)) throw new Error("Unexpected text after a quoted CSV field.");
      continue;
    }
    if (char === '"') {
      if (cell.trim()) throw new Error("Unexpected quote inside an unquoted CSV field.");
      cell = "";
      quoted = true;
      rowHasQuotedField = true;
    } else cell += char;
  }
  if (quoted) throw new Error("Audience CSV contains an unterminated quoted field.");
  if (cells.length || cell.length || afterQuote) endRow();
  return rows;
}

export function parseAudience(raw: string, filename: string): AudienceRow[] {
  assertInputSize(raw, MAX_AUDIENCE_BYTES, "Audience input");
  const trimmed = raw.trim();
  if (filename.toLowerCase().endsWith(".json") || trimmed.startsWith("[") || trimmed.startsWith("{")) {
    let parsed: unknown;
    try { parsed = JSON.parse(trimmed); } catch { throw new Error("Invalid audience JSON."); }
    const rows = Array.isArray(parsed) ? parsed : parsed && typeof parsed === "object" ? (parsed as { recipients?: unknown[] }).recipients : undefined;
    if (!Array.isArray(rows)) throw new Error("Audience JSON must be an array or an object with a recipients array.");
    if (rows.length > MAX_AUDIENCE) throw new Error("Audience exceeds the 500-row limit.");
    return rows.map(normalizedRow);
  }
  const [headers, ...rows] = csvRows(raw.replace(/^\uFEFF/, ""));
  if (!headers?.length || headers.some((header) => !header) || new Set(headers).size !== headers.length) {
    throw new Error("Audience CSV needs unique, nonempty column headers.");
  }
  return rows.map((cells, index) => {
    if (cells.length !== headers.length) throw new Error("Audience CSV row has an unexpected number of columns.");
    return { index: index + 1, values: Object.fromEntries(headers.map((header, column) => [header, cells[column] ?? ""])) };
  });
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function audienceTokens(html: string) {
  return scanTemplates(html).tokens.filter((token) => isPersonalizationField(token) && /^\{\{\s*[A-Za-z_][\w. ]*(?:(?:\s*:\s*default\s*=\s*[^}]+)|(?:\s*\|\s*default\s*:\s*["'][^"']*["']))?\s*\}\}$/i.test(token.raw))
    .sort((a,b) => b.start - a.start);
}

function substitute(html: string, row: AudienceRow, tokens: ReturnType<typeof audienceTokens>): string {
  let rendered = html;
  for (const token of tokens) {
    const key = token.name.trim();
    const short = key.includes(".") ? key.split(".").slice(1).join(".") : key;
    const keys = [key, short, short.replace(/\s+/g, "")];
    const field = keys.find((candidate) => Object.hasOwn(row.values, candidate));
    const value = field === undefined ? "" : row.values[field] ?? "";
    const fallback = token.raw.match(/:default\s*=\s*([^}]+)/i)?.[1]?.trim() ??
      token.raw.match(/\|\s*default\s*:\s*["']([^"']*)["']/i)?.[1] ?? "";
    rendered = rendered.slice(0, token.start) + escapeHtml(value || fallback) + rendered.slice(token.end);
  }
  return rendered;
}

export function renderAudienceRow(html: string, row: AudienceRow): string {
  return substitute(html, row, audienceTokens(html));
}

export async function measureAudienceImpact(
  html: string,
  rows: AudienceRow[],
  options: CheckOptions = {},
): Promise<AudienceImpact> {
  if (rows.length > MAX_AUDIENCE) throw new Error("Audience exceeds the 500-row limit.");
  const tokens = audienceTokens(html);
  const counts = new Map<string, { ruleId: string; message: string; affected: number }>();
  for (const row of rows) {
    const rendered = substitute(html, row, tokens);
    // Per-recipient inputs never leave the local checker. Do not execute custom
    // rule callbacks, network checks, or dynamic template/browser workers.
    const result = await checkHtml(rendered, { ...options, scenarios: false, liveLinks: false, auth: false, browser: false, branches: false, customRules: [], file: "audience.html" });
    const seen = new Set<string>();
    if (/\b(?:hello|hi|dear|hey)\s*,/i.test(rendered)) {
      const ruleId = "audience-empty-personalization";
      seen.add(ruleId);
      const current = counts.get(ruleId) ?? { ruleId, message: "Rendered greeting may be missing the recipient value.", affected: 0 };
      current.affected++;
      counts.set(ruleId, current);
    }
    for (const finding of result.findings) {
      // Never copy dynamic finding text, snippets, paths, IDs from unknown
      // custom rules, or recipient-derived evidence into the aggregate.
      const title = catalog.get(finding.ruleId);
      if (!title || seen.has(finding.ruleId)) continue;
      seen.add(finding.ruleId);
      const current = counts.get(finding.ruleId) ?? { ruleId: finding.ruleId, message: title, affected: 0 };
      current.affected++;
      counts.set(finding.ruleId, current);
    }
  }
  const recipients = rows.length;
  return {
    recipients,
    issues: [...counts.values()].map((issue) => ({ ...issue, share: recipients === 0 ? 0 : issue.affected / recipients }))
      .sort((a,b) => b.affected - a.affected || a.ruleId.localeCompare(b.ruleId)),
  };
}

export function formatAudienceImpact(report: AudienceImpact): string {
  const lines = [`Audience impact: ${report.recipients} recipient(s). Static rule counts only; personal data is omitted.`];
  if (report.issues.length === 0) lines.push(report.recipients ? "No findings in these static checks." : "No recipient rows were supplied.");
  for (const issue of report.issues) {
    const percent = Math.round(issue.share * 100);
    lines.push(`${percent}% (${issue.affected}/${report.recipients}) ${issue.ruleId}: ${issue.message}`);
  }
  return `${lines.join("\n")}\n`;
}
