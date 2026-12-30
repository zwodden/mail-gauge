import { defineRule, draftFromOffset } from "./helpers.js";
import { locationAt } from "../locations.js";
import type { Rule } from "../types.js";

export const GMAIL_CLIP_BYTES = 102400;
export const GMAIL_WARN_BYTES = 90 * 1024;

function clipOffset(source: string, limit: number): number {
  let bytes = 0;
  let offset = 0;
  for (const character of source) {
    const code = character.codePointAt(0) ?? 0;
    bytes += code <= 0x7f ? 1 : code <= 0x7ff ? 2 : code <= 0xffff ? 3 : 4;
    if (bytes > limit) return offset;
    offset += character.length;
  }
  return offset;
}

export const gmailRules: Rule[] = [
  defineRule(
    {
      id: "gmail-clip-size",
      category: "gmail",
      severity: "error",
      title: "Gmail clipping threshold exceeded",
      summary: "Gmail clips HTML larger than about 102 KB and hides the rest behind View entire message.",
      rationale: "The clipped remainder often contains the footer, unsubscribe link, and tracking pixel.",
      fix: "Reduce HTML size: shorten CSS, remove unused markup, and avoid base64 images. Leave headroom for click-tracking rewrites.",
      limitations: "The 102 KB figure is observed Gmail behaviour, not a published specification. Size is measured on the HTML source only.",
    },
    (ctx) => {
      if (ctx.htmlBytes <= GMAIL_CLIP_BYTES) return [];
      const offset = clipOffset(ctx.source, GMAIL_CLIP_BYTES);
      const line = locationAt(ctx.source, offset).line;
      return [
        draftFromOffset(ctx, offset, `HTML is ${ctx.htmlBytes} bytes, above the ~102 KB Gmail clipping threshold. Clipping could start near line ${line}.`),
      ];
    },
  ),
  defineRule(
    {
      id: "gmail-clip-warning",
      category: "gmail",
      severity: "warning",
      title: "Approaching Gmail clipping threshold",
      summary: "HTML above about 90 KB leaves little room for tracking URL rewrites.",
      rationale: "ESPs lengthen every link at send time, which can push a 95 KB template over the clip point.",
      fix: "Aim for well under 90 KB of HTML before tracking is applied.",
    },
    (ctx) => {
      if (ctx.htmlBytes <= GMAIL_WARN_BYTES || ctx.htmlBytes > GMAIL_CLIP_BYTES) return [];
      return [draftFromOffset(ctx, 0, `HTML is ${ctx.htmlBytes} bytes, close to Gmail's clipping threshold.`)];
    },
  ),
  defineRule(
    {
      id: "gmail-unsupported-selector",
      category: "gmail",
      severity: "warning",
      title: "Selectors Gmail commonly drops",
      summary: "Gmail keeps element, class, ID, and combinator selectors, but drops most attribute selectors and pseudo-classes.",
      rationale: "Google documents that Gmail supports only [class~=\"value\"] among attribute selectors, and only :hover among pseudo-classes (web and Android, not iOS). :is(), :where(), and :not(.a, .b) can discard the entire style block.",
      fix: "Inline critical styles. Prefer class selectors. If you use [class~=\"value\"], also reference .value in the stylesheet.",
      limitations: "Gmail mobile apps for non-Google accounts ignore <style> blocks entirely. Combinators such as > and + are allowed. :root is allowed because templates use it to declare color-scheme, and Gmail dropping that rule does not remove the rest of the stylesheet. Outlook.com dark-mode hooks [data-ogsc] and [data-ogsb] are ignored here because Gmail drops them without affecting the rest of the email.",
    },
    (ctx) => {
      const findings = [];
      for (const rule of ctx.parsed.css.rules) {
        if (rule.source !== "style") continue;
        for (const selector of rule.selectors) {
          const attrs = selector.match(/\[[^\]]+\]/g) ?? [];
          const unsafeAttr = attrs.some((attr) =>
            !/^\[\s*class\s*~=\s*(?:"[^"]+"|'[^']+'|[^\s"'\]]+)\s*\]$/i.test(attr) &&
            !/^\[data-ogs[cb]\]$/i.test(attr),
          );
          const pseudoSelector = selector.replace(/\[[^\]]+\]/g, "");
          const unsafePseudo = /:(?!hover\b|root\b)[a-z-]+/i.test(pseudoSelector) || /::[a-z-]+/i.test(pseudoSelector);
          const blockKiller = /:is\(|:where\(|:not\([^)]*,/i.test(pseudoSelector) ||
            attrs.some((attr) => /\bclass\s*~=.*\s+[is]\s*\]$/i.test(attr));
          if (unsafeAttr || unsafePseudo || blockKiller) {
            const offset = Math.max(0, ctx.source.indexOf(selector));
            findings.push(
              draftFromOffset(
                ctx,
                offset,
                blockKiller
                  ? "This selector can cause Gmail to discard the entire <style> block."
                  : "Gmail drops this selector. Use a class or inline style instead.",
              ),
            );
          }
        }
      }
      return findings;
    },
  ),
];
