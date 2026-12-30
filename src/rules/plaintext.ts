import { allHrefs, defineRule, draftFromOffset, isUnsubscribe } from "./helpers.js";
import type { Rule } from "../types.js";

function normalizeUrl(url: string): string {
  return url.replace(/&amp;/g, "&").replace(/\/$/, "").toLowerCase();
}

export const plaintextRules: Rule[] = [
  defineRule(
    {
      id: "plaintext-missing",
      category: "plaintext",
      severity: "warning",
      title: "Plain-text part not supplied",
      summary: "A multipart email should include a plain-text alternative.",
      rationale: "Some clients and accessibility tools prefer text, and a missing part is a spam signal.",
      fix: "Pass --text with the plain-text body that will be sent.",
    },
    (ctx) => {
      if (ctx.text !== undefined) return [];
      return [draftFromOffset(ctx, 0, "No plain-text part was supplied for cross-checking.")];
    },
  ),
  defineRule(
    {
      id: "plaintext-empty",
      category: "plaintext",
      severity: "error",
      title: "Empty plain-text part",
      summary: "The text part must contain the message.",
      rationale: "An empty text part is worse than none for clients that choose it.",
      fix: "Write a plain-text version of the email.",
    },
    (ctx) => {
      if (ctx.text === undefined) return [];
      if (ctx.text.trim()) return [];
      return [draftFromOffset(ctx, 0, "The plain-text part is empty.")];
    },
  ),
  defineRule(
    {
      id: "plaintext-tags",
      category: "plaintext",
      severity: "error",
      title: "HTML tags in the plain-text part",
      summary: "The text part should not contain HTML markup.",
      rationale: "Recipients of the text part will see raw tags.",
      fix: "Strip tags and keep URLs as plain text.",
    },
    (ctx) => {
      if (!ctx.text) return [];
      if (/<\/?(?:html|body|table|div|span|p|a|img|br|td|tr|h[1-6])\b[^>]*>/i.test(ctx.text)) {
        return [draftFromOffset(ctx, 0, "The plain-text part contains HTML tags.")];
      }
      return [];
    },
  ),
  defineRule(
    {
      id: "plaintext-links",
      category: "plaintext",
      severity: "warning",
      title: "HTML links missing from plain text",
      summary: "Every important HTML destination should appear in the text part.",
      rationale: "Text-part readers otherwise cannot reach the offer or the unsubscribe page.",
      fix: "Copy each https URL into the plain-text body.",
    },
    (ctx) => {
      if (!ctx.text) return [];
      const text = ctx.text.toLowerCase();
      const findings = [];
      const seen = new Set<string>();
      for (const { href } of allHrefs(ctx)) {
        if (!/^https?:\/\//i.test(href)) continue;
        const key = normalizeUrl(href);
        if (seen.has(key)) continue;
        seen.add(key);
        const bare = href.replace(/^https?:\/\//i, "").toLowerCase();
        if (!text.includes(href.toLowerCase()) && !text.includes(bare) && !text.includes(normalizeUrl(href))) {
          findings.push(draftFromOffset(ctx, 0, `Plain-text part is missing URL ${href}`));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "plaintext-unsubscribe",
      category: "plaintext",
      severity: "error",
      title: "Unsubscribe missing from plain text",
      summary: "If the HTML has an unsubscribe path, the text part needs one too.",
      rationale: "A recipient who sees only the text part must still be able to opt out.",
      fix: "Add the unsubscribe URL and wording to the plain-text footer.",
    },
    (ctx) => {
      if (!ctx.text) return [];
      const htmlHas = allHrefs(ctx).some(({ href }) => isUnsubscribe(href)) || isUnsubscribe(ctx.source);
      if (!htmlHas) return [];
      if (isUnsubscribe(ctx.text)) return [];
      return [draftFromOffset(ctx, 0, "HTML includes an unsubscribe path, but the plain-text part does not.")];
    },
  ),
];
