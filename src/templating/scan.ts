import { locationAt } from "../locations.js";
import type { EspName } from "../types.js";

export interface TemplateToken {
  esp: EspName;
  raw: string;
  name: string;
  start: number;
  end: number;
  line: number;
  column: number;
  hasFallback: boolean;
  kind: "variable" | "block" | "comment" | "script";
}

export interface TemplateScan {
  tokens: TemplateToken[];
  detected: EspName[];
  mixed: boolean;
  unbalanced: Array<{ message: string; line: number; column: number }>;
}

const MARKETO_TOKEN =
  /\{\{\s*((?:lead|company|system|my|trigger|program|member)\.[^}]+?)\s*\}\}/gi;
const HUBSPOT_TOKEN =
  /\{\{\s*(contact\.[^}]+?|unsubscribe_link(?:_all|_single)?|personalization_token\([^}]+\)[^}]*|site_settings\.[^}]+?)\s*\}\}/gi;
const MAILCHIMP_TOKEN = /\*\|[^|*][^|]*?\|\*/g;
const AMPSCRIPT = /%%\[[\s\S]{0,20000}?\]%%|%%=[\s\S]{0,4000}?=%%|%%[A-Za-z][A-Za-z0-9_]*%%/g;
const ELOQUA = /<span[^>]*class\s*=\s*["'][^"']*eloquaemail[^"']*["'][^>]*>[\s\S]{0,200}?<\/span>|~~eloqua[\s\S]{0,200}?~~/gi;
const LIQUID_TAG = /\{%-?[\s\S]{0,2000}?-?%\}/g;
const HANDLEBARS_BLOCK = /\{\{\s*[#/^>][^}]*\}\}|\{\{\s*else(?:\s+if\b[^}]*)?\s*\}\}/g;

function pushToken(
  tokens: TemplateToken[],
  source: string,
  esp: EspName,
  raw: string,
  name: string,
  start: number,
  kind: TemplateToken["kind"],
  hasFallback: boolean,
): void {
  const loc = locationAt(source, start);
  tokens.push({
    esp,
    raw,
    name,
    start,
    end: start + raw.length,
    line: loc.line,
    column: loc.column,
    hasFallback,
    kind,
  });
}

function overlaps(tokens: TemplateToken[], start: number): boolean {
  return tokens.some((token) => start >= token.start && start < token.end);
}

function countPairs(source: string, open: RegExp, close: RegExp): { opens: number[]; closes: number[] } {
  const opens = [...source.matchAll(open)].map((match) => match.index ?? 0);
  const closes = [...source.matchAll(close)].map((match) => match.index ?? 0);
  return { opens, closes };
}

function looksLikeHubspot(source: string): boolean {
  return /\{\{\s*(contact\.|unsubscribe_link|personalization_token\(|site_settings\.)/i.test(source);
}

function looksLikeMarketo(source: string): boolean {
  return /\{\{\s*(lead|company|system|my|trigger|program|member)\./i.test(source) || /\bmkto(?:Text|Img|Snippet|Module|Container|Video)\b/.test(source);
}

// Literal fallbacks only. Dynamic expressions need the ESP's own preview.
export function hubspotFallback(raw: string): string | undefined {
  const value = raw.match(/\|\s*default\s*\(\s*(["'])([^"']*)\1\s*(?:,\s*true\s*)?\)/i)
    ?? raw.match(/personalization_token\(\s*["'][^"']+["']\s*,\s*(["'])([^"']*)\1\s*\)/i);
  return value?.[2]?.trim() || undefined;
}

export function scanTemplates(source: string): TemplateScan {
  const tokens: TemplateToken[] = [];
  const detected = new Set<EspName>();
  const unbalanced: TemplateScan["unbalanced"] = [];

  for (const match of source.matchAll(MARKETO_TOKEN)) {
    const raw = match[0];
    const inner = raw.slice(2, -2).trim();
    const name = inner.split(":")[0]?.trim() ?? inner;
    const hasFallback = /:default\s*=/i.test(inner) || /^(system|my)\./i.test(name);
    pushToken(tokens, source, "marketo", raw, name, match.index ?? 0, "variable", hasFallback);
    detected.add("marketo");
  }

  for (const match of source.matchAll(HUBSPOT_TOKEN)) {
    const raw = match[0];
    const start = match.index ?? 0;
    if (overlaps(tokens, start)) continue;
    const inner = raw.slice(2, -2).trim();
    const hasFallback =
      /\|\s*default\s*:/i.test(inner) ||
      Boolean(hubspotFallback(inner)) ||
      /^unsubscribe_link/i.test(inner) ||
      /^site_settings\./i.test(inner);
    pushToken(tokens, source, "hubspot", raw, inner, start, "variable", hasFallback);
    detected.add("hubspot");
  }

  const hubspot = looksLikeHubspot(source);
  const marketo = looksLikeMarketo(source);

  for (const match of source.matchAll(LIQUID_TAG)) {
    const raw = match[0];
    const inner = raw.replace(/^\{%-?/, "").replace(/-?%\}$/, "").trim();
    const kind = /^(if|unless|for|case|elsif|else|endif|endunless|endfor|endcase)\b/i.test(inner) ? "block" : "script";
    const esp: EspName = hubspot ? "hubspot" : "liquid";
    pushToken(tokens, source, esp, raw, inner, match.index ?? 0, kind, true);
    detected.add(esp);
  }

  for (const match of source.matchAll(HANDLEBARS_BLOCK)) {
    const raw = match[0];
    const start = match.index ?? 0;
    if (overlaps(tokens, start)) continue;
    const inner = raw.slice(2, -2).trim();
    pushToken(tokens, source, "handlebars", raw, inner, start, inner.startsWith("!") ? "comment" : "block", true);
    detected.add("handlebars");
  }

  for (const match of source.matchAll(/\{\{\s*[^}]{1,400}?\s*\}\}/g)) {
    const raw = match[0];
    const start = match.index ?? 0;
    if (overlaps(tokens, start) || tokens.some((token) => token.start === start)) {
      continue;
    }
    const inner = raw.slice(2, -2).trim();
    if (inner.startsWith("#") || inner.startsWith("/") || inner.startsWith("^") || inner.startsWith(">") || inner.startsWith("!")) {
      continue;
    }
    const hasFallback = /\|\s*default\s*:/i.test(inner) || /\|\s*default\b/i.test(inner);
    let esp: EspName = "generic";
    if (hubspot) esp = "hubspot";
    else if (detected.has("liquid") || /\|/.test(inner)) esp = "liquid";
    else if (detected.has("handlebars")) esp = "handlebars";
    pushToken(tokens, source, esp, raw, inner.split("|")[0]?.trim() ?? inner, start, "variable", hasFallback);
    detected.add(esp);
  }

  for (const match of source.matchAll(MAILCHIMP_TOKEN)) {
    const raw = match[0];
    const name = raw.slice(2, -2);
    const hasFallback = /\*\|[A-Z0-9_]+:[^|]+\|\*/i.test(raw) || /^\s*(IF|ELSE|END|IFNOT):/i.test(name);
    pushToken(tokens, source, "mailchimp", raw, name, match.index ?? 0, /^\s*(IF|ELSE|END|IFNOT):/i.test(name) ? "block" : "variable", hasFallback);
    detected.add("mailchimp");
  }

  for (const match of source.matchAll(AMPSCRIPT)) {
    const raw = match[0];
    const kind = raw.startsWith("%%[") ? "script" : "variable";
    pushToken(tokens, source, "ampscript", raw, raw, match.index ?? 0, kind, true);
    detected.add("ampscript");
  }

  for (const match of source.matchAll(ELOQUA)) {
    pushToken(tokens, source, "eloqua", match[0], match[0], match.index ?? 0, "variable", false);
    detected.add("eloqua");
  }

  const velocityHint =
    /#(?:if|elseif|foreach|set|macro)\s*\(/i.test(source) ||
    /\$!?\{?(?:lead|company|TriggerObject|custom)\b/i.test(source);
  if (velocityHint) {
    for (const match of source.matchAll(/#(?:if|elseif|else|end|foreach|set|macro)\b(?:\s*\([^)]{0,200}\))?/gi)) {
      pushToken(tokens, source, "velocity", match[0], match[0], match.index ?? 0, "script", true);
    }
    for (const match of source.matchAll(/\$!?\{?[A-Za-z][A-Za-z0-9_.]*\}?/g)) {
      const raw = match[0];
      if (raw === "$" || /^\$\d/.test(raw)) continue;
      if (marketo && /^\$\{?[A-Za-z][\w]*\}$/.test(raw) && !/\$\{?(lead|company)\./i.test(raw)) {
        continue;
      }
      const hasFallback = raw.startsWith("$!") || /\|/.test(raw);
      pushToken(tokens, source, "velocity", raw, raw, match.index ?? 0, "variable", hasFallback);
    }
    detected.add("velocity");
  }

  const liquidIf = countPairs(source, /\{%-?\s*if\b/gi, /\{%-?\s*endif\s*-?%\}/gi);
  if (liquidIf.opens.length !== liquidIf.closes.length) {
    const offset = liquidIf.opens[0] ?? liquidIf.closes[0] ?? 0;
    const loc = locationAt(source, offset);
    unbalanced.push({
      message: `${hubspot ? "HubL" : "Liquid"} if/endif blocks are unbalanced (${liquidIf.opens.length} if, ${liquidIf.closes.length} endif).`,
      line: loc.line,
      column: loc.column,
    });
  }
  const liquidFor = countPairs(source, /\{%-?\s*for\b/gi, /\{%-?\s*endfor\s*-?%\}/gi);
  if (liquidFor.opens.length !== liquidFor.closes.length) {
    const offset = liquidFor.opens[0] ?? liquidFor.closes[0] ?? 0;
    const loc = locationAt(source, offset);
    unbalanced.push({
      message: `${hubspot ? "HubL" : "Liquid"} for/endfor blocks are unbalanced (${liquidFor.opens.length} for, ${liquidFor.closes.length} endfor).`,
      line: loc.line,
      column: loc.column,
    });
  }

  const hbOpen = [...source.matchAll(/\{\{\s*#(?:if|unless|each|with)\b/gi)];
  const hbClose = [...source.matchAll(/\{\{\s*\/(?:if|unless|each|with)\b/gi)];
  if (hbOpen.length !== hbClose.length) {
    const offset = hbOpen[0]?.index ?? hbClose[0]?.index ?? 0;
    const loc = locationAt(source, offset);
    unbalanced.push({
      message: `Handlebars block helpers are unbalanced (${hbOpen.length} open, ${hbClose.length} close).`,
      line: loc.line,
      column: loc.column,
    });
  }

  const ampOpen = [...source.matchAll(/%%\[/g)];
  const ampClose = [...source.matchAll(/\]%%/g)];
  if (ampOpen.length !== ampClose.length) {
    const offset = ampOpen[0]?.index ?? ampClose[0]?.index ?? 0;
    const loc = locationAt(source, offset);
    unbalanced.push({
      message: `AMPscript blocks are unbalanced (${ampOpen.length} %%[, ${ampClose.length} ]%%).`,
      line: loc.line,
      column: loc.column,
    });
  }
  const ampInlineOpen = [...source.matchAll(/%%=/g)];
  const ampInlineClose = [...source.matchAll(/=%%/g)];
  if (ampInlineOpen.length !== ampInlineClose.length) {
    const offset = ampInlineOpen[0]?.index ?? ampInlineClose[0]?.index ?? 0;
    const loc = locationAt(source, offset);
    unbalanced.push({
      message: `Inline AMPscript is unbalanced (${ampInlineOpen.length} %%=, ${ampInlineClose.length} =%%).`,
      line: loc.line,
      column: loc.column,
    });
  }

  const mailchimpIf = [...source.matchAll(/\*\|IF(?:NOT)?:/gi)];
  const mailchimpEnd = [...source.matchAll(/\*\|END:IF\|\*/gi)];
  if (mailchimpIf.length !== mailchimpEnd.length) {
    const offset = mailchimpIf[0]?.index ?? mailchimpEnd[0]?.index ?? 0;
    const loc = locationAt(source, offset);
    unbalanced.push({
      message: `Mailchimp conditional merge tags are unbalanced (${mailchimpIf.length} IF, ${mailchimpEnd.length} END:IF).`,
      line: loc.line,
      column: loc.column,
    });
  }

  const velIf = [...source.matchAll(/#if\s*\(/gi)];
  const velEnd = [...source.matchAll(/#end\b/gi)];
  const velForeach = [...source.matchAll(/#foreach\s*\(/gi)];
  if (detected.has("velocity") && velIf.length + velForeach.length !== velEnd.length) {
    const offset = velIf[0]?.index ?? velForeach[0]?.index ?? velEnd[0]?.index ?? 0;
    const loc = locationAt(source, offset);
    unbalanced.push({
      message: `Velocity #if/#foreach blocks are unbalanced (${velIf.length + velForeach.length} open, ${velEnd.length} #end).`,
      line: loc.line,
      column: loc.column,
    });
  }

  // Adjacent CSS closing braces (for example a minified @media block) are
  // not merge delimiters. Mask style contents without moving source offsets.
  const braceSource = source.replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, (style) =>
    style.replace(/[^\n]/g, " "),
  );
  const braceOpen = (braceSource.match(/\{\{/g) ?? []).length;
  const braceClose = (braceSource.match(/\}\}/g) ?? []).length;
  if (braceOpen !== braceClose) {
    const offset = braceSource.indexOf("{{") >= 0 ? braceSource.indexOf("{{") : braceSource.indexOf("}}");
    const loc = locationAt(source, Math.max(0, offset));
    unbalanced.push({
      message: `Curly merge tags are unbalanced (${braceOpen} opening, ${braceClose} closing).`,
      line: loc.line,
      column: loc.column,
    });
  }

  if (/\{\{\s*\$\{|custom_attribute\.\$\{/.test(source)) {
    detected.add("braze");
    detected.delete("liquid");
    detected.delete("generic");
  }
  if (/\{%\s*unsubscribe(?:_link)?\b|\{\{\s*person\./i.test(source)) {
    detected.add("klaviyo");
    detected.delete("liquid");
    detected.delete("generic");
  }
  if (/\{\{\s*(?:unsubscribeUrl|unsubscribeMessageTypeUrl|hostedUnsubscribeUrl)\s*\}\}/.test(source)) {
    detected.add("iterable");
    detected.delete("handlebars");
    detected.delete("generic");
  }
  if (/\{\{\s*(?:#if\s+)?Recipient\./.test(source)) {
    detected.add("pardot");
    detected.delete("handlebars");
    detected.delete("generic");
  }

  const families = [...detected].filter((esp) => esp !== "generic" && esp !== "velocity");
  const mixed = families.length > 1;

  return {
    tokens,
    detected: [...detected],
    mixed,
    unbalanced,
  };
}

export function maskTemplates(source: string, scan: TemplateScan): string {
  if (scan.tokens.length === 0) {
    return source;
  }
  const chars = source.split("");
  for (const token of scan.tokens) {
    if (token.esp === "eloqua" && token.raw.startsWith("<")) {
      continue;
    }
    if (token.esp === "velocity" && token.raw.startsWith("#")) {
      continue;
    }
    for (let i = token.start; i < token.end && i < chars.length; i += 1) {
      if (chars[i] !== "\n") {
        chars[i] = "x";
      }
    }
  }
  return chars.join("");
}

export function isPersonalizationField(token: TemplateToken): boolean {
  if (token.kind !== "variable") {
    return false;
  }
  const name = token.name.toLowerCase();
  if (
    /unsub|optout|opt-out|viewinbrowser|view_email|webview|forward|subscribe|preference|profile|system\.|unsubscribe_link|site_settings\./i.test(
      name,
    )
  ) {
    return false;
  }
  if (token.esp === "marketo" && /^(my|system)\./i.test(token.name)) {
    return false;
  }
  return true;
}
