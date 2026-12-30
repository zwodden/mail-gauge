import { backgroundDeclarationIsEmpty, backgroundValueIsEmpty, defineRule, draftFromElement, draftFromOffset } from "./helpers.js";
import { findElements, getAttr } from "../parse/html.js";
import type { Rule } from "../types.js";

export const cssRules: Rule[] = [
  defineRule(
    {
      id: "css-external-stylesheet",
      category: "css",
      severity: "error",
      title: "External stylesheet",
      summary: "Linked stylesheets are ignored by most email clients.",
      rationale: "Gmail and Outlook do not load <link rel=\"stylesheet\">, so those rules never apply.",
      fix: "Move the CSS into a <style> block and inline critical rules.",
    },
    (ctx) =>
      findElements(ctx.parsed, "link")
        .filter((link) => (getAttr(link, "rel") ?? "").toLowerCase().split(/\s+/).includes("stylesheet"))
        .map((link) => draftFromElement(link, "External stylesheets are not loaded in email.")),
  ),
  defineRule(
    {
      id: "css-import",
      category: "css",
      severity: "error",
      title: "CSS @import",
      summary: "@import is blocked or ignored in email clients.",
      rationale: "Imported fonts and styles silently disappear, including in Apple Mail in some configurations.",
      fix: "Remove @import. Use a hosted font link only as progressive enhancement, with a safe fallback stack.",
    },
    (ctx) => {
      const findings = [];
      const pattern = /@import\b/gi;
      for (const match of ctx.source.matchAll(pattern)) {
        findings.push(draftFromOffset(ctx, match.index ?? 0, "@import is not reliable in email."));
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "css-unbalanced",
      category: "css",
      severity: "error",
      title: "Unbalanced CSS braces",
      summary: "A <style> block with unmatched braces can drop every following rule.",
      rationale: "Clients discard the remainder of a broken stylesheet.",
      fix: "Balance every { with a } inside each style block.",
    },
    (ctx) => {
      if (!ctx.parsed.css.unbalanced) return [];
      return [draftFromOffset(ctx, Math.max(0, ctx.source.search(/<style/i)), "CSS braces are unbalanced.")];
    },
  ),
  defineRule(
    {
      id: "css-position",
      category: "css",
      severity: "warning",
      title: "Absolute or fixed positioning",
      summary: "position:absolute, fixed, and sticky are ignored or clipped in several clients.",
      rationale: "Outlook desktop and Gmail do not support these positioning modes reliably.",
      fix: "Use table layout for placement. Reserve positioning for clients that you have tested.",
    },
    (ctx) => {
      const findings = [];
      const pattern = /position\s*:\s*(absolute|fixed|sticky)/gi;
      for (const match of ctx.source.matchAll(pattern)) {
        findings.push(draftFromOffset(ctx, match.index ?? 0, `position:${match[1]} is not reliable in email.`));
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "css-flex-grid",
      category: "css",
      severity: "warning",
      title: "Flexbox or grid layout",
      summary: "display:flex and display:grid fail in Outlook desktop and several webmail clients.",
      rationale: "The Word rendering engine used by classic Outlook does not implement flex or grid.",
      fix: "Build the layout with tables. Use flex or grid only as progressive enhancement inside a media query you have tested.",
    },
    (ctx) => {
      const findings = [];
      const pattern = /display\s*:\s*(flex|inline-flex|grid|inline-grid)/gi;
      for (const match of ctx.source.matchAll(pattern)) {
        findings.push(draftFromOffset(ctx, match.index ?? 0, `display:${match[1]} is not supported in classic Outlook.`));
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "css-background-image",
      category: "css",
      severity: "warning",
      title: "CSS background image",
      summary: "Background images need a VML fallback for Outlook desktop. An empty url() is reported separately and should be removed.",
      rationale: "Classic Outlook ignores CSS background images on most elements. Marketo, Marketing Cloud, and HubSpot exports often leave background-image:url('') behind when no image is set.",
      fix: "Remove an empty background-image declaration. For a real image, add a VML v:rect or v:background inside an <!--[if mso]> conditional, and keep a background colour fallback.",
    },
    (ctx) => {
      const findings = [];
      const pattern = /background(?:-image)?\s*:[^;]*url\(/gi;
      const hasVml = /<v:(?:rect|fill|background)\b/i.test(ctx.source);
      for (const match of ctx.source.matchAll(pattern)) {
        const offset = match.index ?? 0;
        if (backgroundDeclarationIsEmpty(ctx.source, offset) || backgroundValueIsEmpty(match[0])) {
          findings.push(draftFromOffset(ctx, offset, "Empty background-image declaration, remove it."));
          continue;
        }
        if (hasVml) continue;
        findings.push(draftFromOffset(ctx, offset, "CSS background image has no Outlook VML fallback."));
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "css-style-in-body",
      category: "css",
      severity: "info",
      title: "Style block outside head",
      summary: "Some clients ignore <style> blocks that appear in the body.",
      rationale: "Gmail has historically been stricter about where embedded CSS lives.",
      fix: "Move <style> blocks into <head>.",
    },
    (ctx) => {
      const findings = [];
      for (const style of findElements(ctx.parsed, "style")) {
        const parent = style.parentNode;
        if (parent && "tagName" in parent && parent.tagName !== "head") {
          findings.push(draftFromElement(style, "<style> is outside <head>."));
        }
      }
      return findings;
    },
  ),
];
