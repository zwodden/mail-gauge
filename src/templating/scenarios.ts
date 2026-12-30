import type { TemplateScan, TemplateToken } from "./scan.js";
import { hubspotFallback, isPersonalizationField } from "./scan.js";

export type ScenarioName = "empty" | "long" | "special";

export interface ScenarioResult {
  name: ScenarioName;
  html: string;
}

const LONG_VALUE = "Alexandria Cassandra Montgomery-Worthington III of Greater Exampleton";
const SPECIAL_VALUE = `O'Reilly & Co. "quoted"`;

function fallbackValue(token: TemplateToken): string | undefined {
  const marketo = token.raw.match(/:default\s*=\s*([^}]+)/i);
  if (marketo?.[1]) {
    return marketo[1].trim();
  }
  const liquid = token.raw.match(/\|\s*default\s*:\s*["']?([^"'|}]+)["']?/i);
  if (liquid?.[1]) {
    return liquid[1].trim();
  }
  return token.esp === "hubspot" ? hubspotFallback(token.raw) : undefined;
}

function replacement(token: TemplateToken, scenario: ScenarioName): string {
  if (!isPersonalizationField(token)) {
    return token.raw;
  }
  if (scenario === "empty") {
    return fallbackValue(token) ?? "";
  }
  if (scenario === "long") {
    return LONG_VALUE;
  }
  return SPECIAL_VALUE;
}

export function applyScenario(source: string, scan: TemplateScan, scenario: ScenarioName): string {
  const tokens = [...scan.tokens].sort((a, b) => b.start - a.start);
  let output = source;
  for (const token of tokens) {
    if (token.kind !== "variable") {
      continue;
    }
    const value = replacement(token, scenario);
    output = output.slice(0, token.start) + value + output.slice(token.end);
  }
  return output;
}

export function renderScenarios(source: string, scan: TemplateScan): ScenarioResult[] {
  if (scan.tokens.filter((token) => token.kind === "variable").length === 0) {
    return [];
  }
  return (["empty", "long", "special"] as ScenarioName[]).map((name) => ({
    name,
    html: applyScenario(source, scan, name),
  }));
}
