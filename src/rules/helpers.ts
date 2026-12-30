import type { CheckContext } from "../context.js";
import type { FindingDraft, Rule, RuleMeta, Severity } from "../types.js";
import { ancestors, getAttr, isElement, locationOf, textContent, type HtmlElement, type HtmlNode } from "../parse/html.js";
import { parseDeclarations } from "../parse/css.js";
import { locationAt, snippetAt } from "../locations.js";

export function defineRule(meta: RuleMeta, check: Rule["check"]): Rule {
  return { meta, check };
}

export function draftFromElement(element: HtmlElement, message: string, extra: Partial<FindingDraft> = {}): FindingDraft {
  const loc = locationOf(element);
  return {
    message,
    line: loc.line,
    column: loc.column,
    endLine: loc.endLine,
    endColumn: loc.endColumn,
    ...extra,
  };
}

export function draftFromOffset(ctx: CheckContext, offset: number, message: string, extra: Partial<FindingDraft> = {}): FindingDraft {
  const loc = locationAt(ctx.source, Math.max(0, offset));
  return {
    message,
    line: loc.line,
    column: loc.column,
    snippet: snippetAt(ctx.source, loc.line),
    ...extra,
  };
}

export function styleMap(element: HtmlElement): Map<string, string> {
  const map = new Map<string, string>();
  const style = getAttr(element, "style");
  if (!style) {
    return map;
  }
  for (const declaration of parseDeclarations(style)) {
    map.set(declaration.property, declaration.value);
  }
  return map;
}

export function visibleText(ctx: CheckContext): string {
  return textContent(ctx.parsed.document).replace(/\s+/g, " ").trim();
}

function originalAttr(ctx: CheckContext, element: HtmlElement, name: string): string | undefined {
  const parsed = getAttr(element, name);
  const loc = element.sourceCodeLocation?.attrs?.[name];
  if (!loc) return parsed;
  const raw = ctx.source.slice(loc.startOffset, loc.endOffset);
  // The parsed value is entity-decoded and belongs to this exact attribute.
  // Recover original text only when the template masker changed its value.
  if (raw === ctx.masked.slice(loc.startOffset, loc.endOffset)) return parsed;
  const match = raw.match(/^[^=]+\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/);
  return (match?.[1] ?? match?.[2] ?? match?.[3])?.replace(/&amp;/gi, "&") ?? parsed;
}

export function allHrefs(ctx: CheckContext): Array<{ element: HtmlElement; href: string }> {
  return ctx.parsed.elements
    .filter((element) => element.tagName === "a" || element.tagName === "area")
    .map((element) => {
      const parsed = getAttr(element, "href") ?? "";
      return { element, href: originalAttr(ctx, element, "href") ?? parsed };
    });
}

export function isUnsubscribe(value: string): boolean {
  return /unsub|opt[-_ ]?out|email[-_ ]?preferences|manage[-_ ]?preferences|subscription[-_ ]center|list-unsubscribe|\{\{\s*system\.unsubscribelink|\{\{\s*unsubscribe_link|\*\|unsub\|\*|\*\|update_profile\|\*|%%unsub|%%subscription_center|%%profile_center|unsubscribe_link|unsubscribeUrl|hostedUnsubscribeUrl|set_user_to_unsubscribed_url/i.test(
    value,
  );
}

function hiddenForCompliance(element: HtmlElement): boolean {
  const style = getAttr(element, "style") ?? "";
  return ["script", "style", "template"].includes(element.tagName) ||
    getAttr(element, "hidden") !== undefined ||
    /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\b/i.test(style);
}

// Inspect body text, not source comments or attributes. Preserve masked
// template tokens so ESP address and full-link generators remain recognizable.
export function complianceBodyText(ctx: CheckContext): string {
  const body = ctx.parsed.elements.find((element) => element.tagName === "body");
  if (!body) return "";
  const parts: string[] = [];
  function collect(node: HtmlNode): void {
    if (isElement(node) && hiddenForCompliance(node)) return;
    if (node.nodeName === "#text" && "value" in node) {
      const loc = node.sourceCodeLocation;
      const raw = loc ? ctx.source.slice(loc.startOffset, loc.endOffset) : "";
      parts.push(loc && raw !== ctx.masked.slice(loc.startOffset, loc.endOffset) ? raw : node.value);
    }
    if ("childNodes" in node) for (const child of node.childNodes) collect(child);
  }
  collect(body);
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

export function hasUnsubscribePath(ctx: CheckContext): boolean {
  for (const { element, href } of allHrefs(ctx)) {
    if (hiddenForCompliance(element) || ancestors(element).some(hiddenForCompliance)) continue;
    const target = href.trim();
    if (!target || !(isUnsubscribe(target) || isUnsubscribe(textContent(element)))) continue;
    if (isTemplateUrl(target) && isUnsubscribe(target)) return true;
    try {
      const url = new URL(target);
      if ((url.protocol === "http:" || url.protocol === "https:") && url.hostname) return true;
      if (url.protocol === "mailto:" && /[^@\s]+@[^@\s]+/.test(url.pathname)) return true;
    } catch {
      // Placeholders and bare words are not destinations.
    }
  }
  // Klaviyo's full-link tag may be placed directly in the body.
  return /\{%\s*unsubscribe\s*%\}/i.test(complianceBodyText(ctx));
}

export function isTemplateUrl(value: string): boolean {
  return /\{\{|\{%|\*\|[^|]+\|\*|~~eloqua|\$!?\{?[A-Za-z]|%%[=[]|%%[A-Za-z][A-Za-z0-9_]*%%/.test(value);
}

const INBOX_PADDING_ENTITY = /&nbsp;|&zwnj;|&zwj;|&#0*160;|&#0*847;|&#0*8204;|&#0*8205;|&#0*65279;|&#0*8199;|&#x0*a0;|&#x0*34f;|&#x0*200c;|&#x0*200d;|&#x0*feff;/gi;
const INBOX_PADDING_CODES = new Set([0x00a0, 0x034f, 0x200b, 0x200c, 0x200d, 0x2060, 0xfeff, 0x00ad]);

function stripInboxPaddingChars(text: string): string {
  let output = "";
  for (const char of text) {
    output += INBOX_PADDING_CODES.has(char.codePointAt(0) ?? 0) ? " " : char;
  }
  return output;
}

/** Visible copy after removing inbox-preview padding such as &nbsp; and zero-width joiners. */
export function visibleCopy(text: string): string {
  return stripInboxPaddingChars(text.replace(INBOX_PADDING_ENTITY, " ")).replace(/\s+/g, " ").trim();
}

export function realWordCount(text: string): number {
  return visibleCopy(text)
    .split(" ")
    .filter((word) => /[A-Za-z0-9]/.test(word)).length;
}

export function backgroundValueIsEmpty(value: string): boolean {
  if (!/url\(/i.test(value)) return false;
  const urls = [...value.matchAll(/url\(\s*(['"]?)([\s\S]*?)\1\s*\)/gi)];
  return urls.length > 0 && urls.every((url) => !(url[2] ?? "").trim());
}

export function backgroundDeclarationIsEmpty(source: string, offset: number): boolean {
  const slice = source.slice(offset, offset + 280);
  const decl = slice.match(/^background(?:-image)?\s*:\s*([^;{}]+)/i);
  return decl ? backgroundValueIsEmpty(decl[1] ?? "") : false;
}

export function looksLikeUrl(value: string): boolean {
  return /^(https?:)?\/\//i.test(value) || /^www\./i.test(value) || /^[a-z0-9.-]+\.[a-z]{2,}([/:?]|$)/i.test(value);
}

export function hostOf(url: string): string | undefined {
  try {
    const normalized = url.startsWith("//") ? `https:${url}` : url;
    return new URL(normalized).hostname.toLowerCase();
  } catch {
    return undefined;
  }
}

export { isPrivateHost } from "../net/address.js";

export function isStagingHost(host: string): boolean {
  return /(^|\.)(staging|stage|dev|qa|uat|preview|sandbox|test|localhost)(\.|$)/i.test(host) || /ngrok|localtunnel|mailtrap|example\.invalid/i.test(host);
}

export const MARKETING_PRESET: Partial<Record<"marketing", Severity | "off">> = {};
