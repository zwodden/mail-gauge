import { allHrefs, defineRule, draftFromOffset, isUnsubscribe, realWordCount, visibleCopy } from "./helpers.js";
import { getAttr, textContent, type HtmlElement } from "../parse/html.js";
import type { Rule } from "../types.js";

function preheaderText(ctx: { parsed: { elements: HtmlElement[] }; source: string }): string | undefined {
  for (const element of ctx.parsed.elements) {
    const style = getAttr(element, "style") ?? "";
    const cls = getAttr(element, "class") ?? "";
    if (/preheader/i.test(cls) || (/display\s*:\s*none/i.test(style) && /mso-hide\s*:\s*all/i.test(style))) {
      const text = visibleCopy(textContent(element));
      if (text) return text;
    }
  }
  const match = ctx.source.match(/class=["'][^"']*preheader[^"']*["'][^>]*>([\s\S]*?)<\//i);
  return visibleCopy(match?.[1]?.replace(/<[^>]+>/g, "") ?? "") || undefined;
}

export const contentRules: Rule[] = [
  defineRule(
    {
      id: "content-preheader",
      category: "content",
      severity: "warning",
      title: "Missing preheader",
      summary: "Inbox preview text should be set deliberately.",
      rationale: "Without a preheader, clients pull the first visible words, often \"View in browser\".",
      fix: "Add hidden preheader text near the start of the body.",
    },
    (ctx) => {
      if (ctx.preheader?.trim() || preheaderText(ctx)) return [];
      return [draftFromOffset(ctx, 0, "No preheader text was found.")];
    },
  ),
  defineRule(
    {
      id: "content-preheader-length",
      category: "content",
      severity: "warning",
      title: "Preheader length",
      summary: "Preview text works best between about 40 and 110 characters.",
      rationale: "Very short preheaders waste the preview; very long ones are cut off mid-word.",
      fix: "Rewrite the preheader to a single useful sentence.",
    },
    (ctx) => {
      const text = ctx.preheader?.trim() || preheaderText(ctx);
      if (!text) return [];
      if (text.length < 35 || text.length > 140) {
        return [draftFromOffset(ctx, 0, `Preheader is ${text.length} characters; aim for roughly 40 to 110.`)];
      }
      return [];
    },
  ),
  defineRule(
    {
      id: "content-subject",
      category: "content",
      severity: "warning",
      title: "Subject line checks",
      summary: "When a subject is supplied, it should be present and a reasonable length.",
      rationale: "Empty or very long subjects are truncated and look unfinished.",
      fix: "Provide --subject and keep it near 30 to 60 characters.",
      limitations: "If no subject is supplied, this rule only records that subject checks were skipped.",
    },
    (ctx) => {
      if (ctx.subject === undefined) {
        return [draftFromOffset(ctx, 0, "No subject was supplied, so subject-line checks were skipped.", { severity: "info" })];
      }
      const subject = ctx.subject.trim();
      if (!subject) {
        return [draftFromOffset(ctx, 0, "Subject is empty.", { severity: "error" })];
      }
      if (subject.length > 78) {
        return [draftFromOffset(ctx, 0, `Subject is ${subject.length} characters and will be truncated in many inboxes.`)];
      }
      if (ctx.preheader && subject.toLowerCase() === ctx.preheader.trim().toLowerCase()) {
        return [draftFromOffset(ctx, 0, "Preheader repeats the subject instead of adding information.")];
      }
      return [];
    },
  ),
  defineRule(
    {
      id: "content-lorem",
      category: "content",
      severity: "error",
      title: "Lorem ipsum copy",
      summary: "Placeholder Latin must not ship.",
      rationale: "Lorem ipsum is unfinished content.",
      fix: "Replace it with final copy.",
    },
    (ctx) => {
      const index = ctx.source.search(/lorem ipsum/i);
      if (index === -1) return [];
      return [draftFromOffset(ctx, index, "Lorem ipsum placeholder copy is still present.")];
    },
  ),
  defineRule(
    {
      id: "content-todo",
      category: "content",
      severity: "error",
      title: "TODO or FIXME left in the email",
      summary: "Author notes must be removed before send.",
      rationale: "TODO comments and visible notes leak into production.",
      fix: "Resolve the note and delete it.",
    },
    (ctx) => {
      const index = ctx.source.search(/\b(TODO|FIXME|TBD)\b/);
      if (index === -1) return [];
      return [draftFromOffset(ctx, index, "A TODO, FIXME, or TBD note is still present.")];
    },
  ),
  defineRule(
    {
      id: "tracking-utm-missing",
      category: "tracking",
      severity: "warning",
      title: "Campaign links missing UTM parameters",
      summary: "Marketing links should carry consistent campaign parameters.",
      rationale: "Missing UTMs make it impossible to attribute clicks.",
      fix: "Add utm_source, utm_medium, and utm_campaign to campaign links. Leave unsubscribe links untagged.",
    },
    (ctx) => {
      if (ctx.config.preset === "transactional") return [];
      const findings = [];
      for (const { element, href } of allHrefs(ctx)) {
        if (!/^https?:\/\//i.test(href) || isUnsubscribe(href) || /preference|optout|opt-out|view[-_]?in[-_]?browser|view_as_page|privacy|legal|terms/i.test(href)) continue;
        if (ctx.config.preset !== "marketing" && ctx.config.preset !== "strict") continue;
        if (!/[?&]utm_source=/i.test(href) || !/[?&]utm_medium=/i.test(href) || !/[?&]utm_campaign=/i.test(href)) {
          findings.push({
            message: `Campaign link is missing UTM parameters: ${href}`,
            line: element.sourceCodeLocation?.startLine ?? 1,
            column: element.sourceCodeLocation?.startCol ?? 1,
          });
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "tracking-utm-inconsistent",
      category: "tracking",
      severity: "warning",
      title: "Inconsistent UTM campaign values",
      summary: "Links in one email should share the same utm_campaign unless the difference is intentional.",
      rationale: "Mixed campaign names split reporting.",
      fix: "Use one utm_campaign value, and vary utm_content for individual links.",
    },
    (ctx) => {
      const campaigns = new Set<string>();
      for (const { href } of allHrefs(ctx)) {
        const match = href.match(/[?&]utm_campaign=([^&]+)/i);
        if (match?.[1]) campaigns.add(decodeURIComponent(match[1]).toLowerCase());
      }
      if (campaigns.size > 1) {
        return [draftFromOffset(ctx, 0, `Multiple utm_campaign values found: ${[...campaigns].join(", ")}.`)];
      }
      return [];
    },
  ),
  defineRule(
    {
      id: "spam-phrases",
      category: "spam",
      severity: "warning",
      title: "High-risk spam phrases",
      summary: "A small set of phrases is strongly associated with bulk abuse.",
      rationale: "These phrases are not proof of spam, but they raise filter scores and recipient suspicion.",
      fix: "Rewrite the claim in specific, factual language.",
      limitations: "This is a short conservative list, not a SpamAssassin replacement.",
    },
    (ctx) => {
      const findings = [];
      const pattern = /\b(100% free|risk[- ]free|you have won|congratulations,? you won|act now!!!|crypto giveaway|wire transfer immediately)\b/gi;
      for (const match of ctx.source.matchAll(pattern)) {
        findings.push(draftFromOffset(ctx, match.index ?? 0, `High-risk phrase: ${match[0]}`));
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "spam-shortener",
      category: "spam",
      severity: "warning",
      title: "URL shortener",
      summary: "Public shorteners hide the destination and are abused by phishers.",
      rationale: "Filters and recipients distrust bit.ly-style links in email.",
      fix: "Link to the real branded https URL.",
    },
    (ctx) => {
      const findings = [];
      for (const { element, href } of allHrefs(ctx)) {
        if (/https?:\/\/(bit\.ly|tinyurl\.com|t\.co|goo\.gl|ow\.ly|is\.gd|buff\.ly)\//i.test(href)) {
          findings.push({
            message: `Link uses a public URL shortener: ${href}`,
            line: element.sourceCodeLocation?.startLine ?? 1,
            column: element.sourceCodeLocation?.startCol ?? 1,
          });
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "spam-hidden-text",
      category: "spam",
      severity: "warning",
      title: "Large hidden text block",
      summary: "A hidden block of real words looks like keyword stuffing. Standard preheader spacers made of &nbsp; and zero-width characters are ignored.",
      rationale: "Filters treat hidden keyword blocks as abuse. Inbox padding such as U+034F, U+200C, U+200D, U+FEFF, &zwnj;, and &nbsp; is normal preview spacing, not hidden copy.",
      fix: "Keep hidden text limited to a short preheader. Do not hide paragraphs of real words.",
      limitations: "A hidden preheader is ignored when, after removing spacer characters, the remaining copy is short. Substantial real words in a display:none block are still reported.",
    },
    (ctx) => {
      const findings = [];
      for (const element of ctx.parsed.elements) {
        const style = getAttr(element, "style") ?? "";
        if (!/display\s*:\s*none/i.test(style)) continue;
        const cleaned = visibleCopy(textContent(element));
        if (cleaned.length > 180 && realWordCount(cleaned) >= 8) {
          findings.push({
            message: "Hidden block contains a large amount of text.",
            line: element.sourceCodeLocation?.startLine ?? 1,
            column: element.sourceCodeLocation?.startCol ?? 1,
          });
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "spam-all-caps-subject",
      category: "spam",
      severity: "warning",
      title: "Subject is mostly capitals",
      summary: "An all-caps subject looks like shouting and raises spam scores.",
      rationale: "Mailbox providers and recipients both treat this as a negative signal.",
      fix: "Use sentence case.",
    },
    (ctx) => {
      if (!ctx.subject) return [];
      const letters = ctx.subject.replace(/[^A-Za-z]/g, "");
      if (letters.length >= 8 && letters === letters.toUpperCase()) {
        return [draftFromOffset(ctx, 0, "Subject is written in all capitals.")];
      }
      return [];
    },
  ),
];
