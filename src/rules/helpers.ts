import type { CheckContext } from "../context.js";
import type { FindingDraft, Rule, RuleMeta, Severity } from "../types.js";
import { getAttr, locationOf, textContent, type HtmlElement } from "../parse/html.js";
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
  const loc = element.sourceCodeLocation;
  if (!loc) {
    return getAttr(element, name);
  }
  const raw = ctx.source.slice(loc.startOffset, loc.endOffset);
  const match = raw.match(new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return match?.[2] ?? match?.[3] ?? match?.[4] ?? getAttr(element, name);
}

export function allHrefs(ctx: CheckContext): Array<{ element: HtmlElement; href: string }> {
  return ctx.parsed.elements
    .filter((element) => element.tagName === "a" || element.tagName === "area")
    .map((element) => {
      const parsed = getAttr(element, "href") ?? "";
      if (/^x+$/i.test(parsed.trim())) {
        return { element, href: (originalAttr(ctx, element, "href") ?? parsed).replace(/&amp;/g, "&") };
      }
      return { element, href: parsed };
    });
}

export function isUnsubscribe(value: string): boolean {
  return /unsub|opt[-_ ]?out|email[-_ ]?preferences|manage[-_ ]?preferences|subscription[-_ ]center|list-unsubscribe|\{\{\s*system\.unsubscribelink|\{\{\s*unsubscribe_link|\*\|unsub\|\*|\*|update_profile\|\*|%%unsub|%%subscription_center|%%profile_center/i.test(
    value,
  );
}

export function isTemplateUrl(value: string): boolean {
  return /\{\{|\{%|\*\|[^|]+\|\*|~~eloqua|\$!?\{?[A-Za-z]|%%[=[]/.test(value);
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
