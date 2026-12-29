import { defineRule, draftFromElement, draftFromOffset } from "./helpers.js";
import { findElements, getAttr, textContent } from "../parse/html.js";
import type { Rule } from "../types.js";

export const depthRules: Rule[] = [
  defineRule(
    {
      id: "dark-outlook-ogsc",
      category: "dark-mode",
      severity: "info",
      title: "No Outlook.com dark-mode selectors",
      summary: "Outlook.com applies dark mode with [data-ogsc] and [data-ogsb], not prefers-color-scheme.",
      rationale: "A prefers-color-scheme block does not restyle Outlook.com. data-ogsc targets text colour and data-ogsb targets background.",
      fix: "Add [data-ogsc] and [data-ogsb] rules if Outlook.com dark mode matters for this audience.",
      limitations: "Gmail ignores both prefers-color-scheme and these Outlook.com attributes, and applies its own inversion.",
    },
    (ctx) => {
      if (!/prefers-color-scheme/i.test(ctx.source)) return [];
      if (/\[data-ogsc\]|\[data-ogsb\]/i.test(ctx.source)) return [];
      return [draftFromOffset(ctx, 0, "Dark-mode CSS uses prefers-color-scheme but not Outlook.com [data-ogsc] or [data-ogsb].")];
    },
  ),
  defineRule(
    {
      id: "gmail-jsonld",
      category: "gmail",
      severity: "warning",
      title: "Invalid Gmail JSON-LD markup",
      summary: "Gmail markup in JSON-LD must parse and declare a schema.org @context.",
      rationale: "Gmail ignores markup that is not valid JSON-LD with a schema.org context.",
      fix: "Use <script type=\"application/ld+json\"> with valid JSON and \"@context\": \"https://schema.org\".",
    },
    (ctx) => {
      const findings = [];
      for (const script of findElements(ctx.parsed, "script")) {
        if ((getAttr(script, "type") ?? "").toLowerCase() !== "application/ld+json") continue;
        const raw = textContent(script).trim();
        try {
          const parsed = JSON.parse(raw) as { "@context"?: unknown };
          const context = String(parsed["@context"] ?? "");
          if (!/schema\.org/i.test(context)) {
            findings.push(draftFromElement(script, "JSON-LD is missing a schema.org @context."));
          }
        } catch {
          findings.push(draftFromElement(script, "JSON-LD markup is not valid JSON."));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "gmail-style-size",
      category: "gmail",
      severity: "warning",
      title: "Gmail style block size",
      summary: "Gmail discards a style block that pushes combined CSS past 16,384 characters.",
      rationale: "Google documents a 16,384-character limit for the combined contents of style blocks.",
      fix: "Shorten embedded CSS and inline the rules that must survive.",
    },
    (ctx) => {
      const css = findElements(ctx.parsed, "style")
        .map((style) => textContent(style))
        .join("");
      if (css.length <= 16384) return [];
      return [draftFromOffset(ctx, Math.max(0, ctx.source.search(/<style/i)), `Embedded CSS is ${css.length} characters, above Gmail's 16,384-character limit.`)];
    },
  ),
  defineRule(
    {
      id: "outlook-dpi",
      category: "outlook",
      severity: "info",
      title: "Missing Outlook 96 DPI setting",
      summary: "Classic Outlook can scale images incorrectly unless PixelsPerInch is set to 96.",
      rationale: "Office documents default to a different DPI, which enlarges images and VML in Outlook desktop.",
      fix: "Add <!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]--> and xmlns:o on html.",
    },
    (ctx) => {
      if (/PixelsPerInch>\s*96\s*</i.test(ctx.source)) return [];
      if (!/<v:|width="6\d\d"/i.test(ctx.source)) return [];
      return [draftFromOffset(ctx, 0, "Classic Outlook 96 DPI OfficeDocumentSettings were not found.")];
    },
  ),
  defineRule(
    {
      id: "responsive-min-width",
      category: "responsive",
      severity: "warning",
      title: "min-width wider than a phone",
      summary: "A min-width above 480px forces horizontal scrolling on small screens.",
      rationale: "Unlike width, min-width cannot shrink unless a later rule overrides it.",
      fix: "Remove the large min-width or override it inside a max-width media query.",
    },
    (ctx) => {
      const findings = [];
      for (const element of ctx.parsed.elements) {
        const style = getAttr(element, "style") ?? "";
        const match = style.match(/min-width\s*:\s*(\d+)px/i);
        if (match && Number(match[1]) > 480) {
          findings.push(draftFromElement(element, `min-width ${match[1]}px is wider than a phone viewport.`));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "tracking-utm-medium",
      category: "tracking",
      severity: "info",
      title: "utm_medium is not email",
      summary: "Email campaign links usually set utm_medium=email.",
      rationale: "A different medium splits email traffic into another reporting bucket.",
      fix: "Set utm_medium=email unless the analytics plan intentionally uses another value.",
    },
    (ctx) => {
      const findings = [];
      for (const element of ctx.parsed.elements.filter((item) => item.tagName === "a")) {
        const href = getAttr(element, "href") ?? "";
        const match = href.match(/[?&]utm_medium=([^&]+)/i);
        if (match?.[1] && decodeURIComponent(match[1]).toLowerCase() !== "email") {
          findings.push(draftFromElement(element, `utm_medium is "${decodeURIComponent(match[1])}", not email.`));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "content-preheader-padding",
      category: "content",
      severity: "info",
      title: "Preheader has no inbox padding",
      summary: "Without trailing whitespace characters, inbox previews can leak the first body words after a short preheader.",
      rationale: "A common pattern is to follow the preheader with repeated &nbsp;&zwnj; or similar hidden padding.",
      fix: "Pad the hidden preheader so the inbox preview does not continue into body copy.",
    },
    (ctx) => {
      const preheader = ctx.parsed.elements.find((element) => /preheader/i.test(getAttr(element, "class") ?? ""));
      if (!preheader) return [];
      const html = ctx.source.slice(
        preheader.sourceCodeLocation?.startOffset ?? 0,
        preheader.sourceCodeLocation?.endOffset ?? 0,
      );
      if (/&nbsp;|&zwnj;|&#8199;|&#847;|\u200c|\u00a0/.test(html) || /&nbsp;|&zwnj;/.test(ctx.source.slice((preheader.sourceCodeLocation?.endOffset ?? 0), (preheader.sourceCodeLocation?.endOffset ?? 0) + 400))) {
        return [];
      }
      return [draftFromElement(preheader, "Preheader has no trailing whitespace padding for inbox previews.")];
    },
  ),
];
