export interface AuthSummary {
  mode: "message" | "dns";
  domain?: string;
  dkim: Array<{ result: string; domain?: string; selector?: string; aligned?: boolean; comment?: string }>;
  spf?: { result: string; domain?: string; aligned?: boolean; comment?: string };
  dmarc?: { result: string; policy?: string; aligned?: boolean; comment?: string };
  bimi?: { result: string; comment?: string; location?: string };
  authenticationResults: string[];
  notes: string[];
}

export function parseAuthenticationResults(headers: Record<string, string> | undefined): string[] {
  const raw = headers?.["authentication-results"];
  if (!raw) {
    return [];
  }
  return raw.split(/,(?=\s*[a-z0-9.-]+\s*;)/i).map((part) => part.trim()).filter(Boolean);
}

// Read only method results at the start of a clause. Comments and quoted
// property values may contain arbitrary text, including semicolons.
function clauses(value: string): string[] {
  let depth = 0;
  let quoted = false;
  let part = "";
  const result: string[] = [];
  for (let i = 0; i < value.length; i++) {
    const char = value[i]!;
    if ((quoted || depth) && char === "\\") { i++; continue; }
    if (!depth && char === '"') { quoted = !quoted; part += " "; continue; }
    if (quoted) continue;
    if (char === "(") { depth++; part += " "; continue; }
    if (char === ")") { if (!depth) return []; depth--; continue; }
    if (depth) continue;
    if (char === ";") { result.push(part.trim()); part = ""; }
    else part += char;
  }
  if (quoted || depth) return [];
  result.push(part.trim());
  return result;
}

export function receiverResults(value: string) {
  const [source, ...parts] = clauses(value);
  const receiver = source?.match(/^([a-z0-9][a-z0-9.-]*)(?:\s+\d+)?$/i)?.[1]?.toLowerCase();
  if (!receiver || !parts.length) return undefined;
  const results: Array<{ method: string; result: string }> = [];
  for (const clause of parts) {
    const match = /^(spf|dkim|dmarc|arc|bimi)(?:\/\d+)?\s*=\s*(pass|fail|softfail|neutral|none|policy|temperror|permerror|bestguesspass|hardfail)(?=\s|$)/i.exec(clause);
    if (match) results.push({ method: match[1]!.toLowerCase(), result: match[2]!.toLowerCase() });
  }
  return { receiver, results };
}
