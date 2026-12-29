import { defineRule, draftFromElement, draftFromOffset, styleMap } from "./helpers.js";
import { findElements, getAttr, isElement, textContent, type HtmlElement } from "../parse/html.js";
import { computedStyle, inheritedBackground, inheritedColor, isHidden } from "../style/cascade.js";
import { contrastRatio, parseColor, parseFontSize, requiredRatio } from "../color/contrast.js";
import type { Rule } from "../types.js";

function directText(element: HtmlElement): string {
  return element.childNodes
    .filter((child) => child.nodeName === "#text" && "value" in child)
    .map((child) => ("value" in child ? child.value : ""))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

export const a11yRules: Rule[] = [
  defineRule(
    {
      id: "a11y-contrast",
      category: "a11y",
      severity: "warning",
      title: "Insufficient colour contrast",
      summary: "Text must meet WCAG AA contrast against its background.",
      rationale: "Low contrast fails readers with low vision and fails in many dark-mode inversions.",
      fix: "Darken the text or lighten the background until the ratio is at least 4.5:1, or 3:1 for large text.",
      limitations: "Contrast is estimated from inline styles, simple class selectors, and bgcolor. Text over photos, gradients, and client dark-mode inversion is not simulated.",
    },
    (ctx) => {
      const findings = [];
      for (const element of ctx.parsed.elements) {
        if (isHidden(ctx, element)) continue;
        const text = directText(element);
        if (text.length < 2) continue;
        const background = inheritedBackground(ctx, element);
        if (background.image) continue;
        const fg = parseColor(inheritedColor(ctx, element));
        const bg = parseColor(background.color);
        if (!fg || !bg || fg.a < 1 || bg.a < 1) continue;
        const style = computedStyle(ctx, element);
        const size = parseFontSize(style.fontSize) ?? 16;
        const bold = /^(bold|[7-9]00)$/i.test(style.fontWeight ?? "");
        const ratio = contrastRatio(fg, bg);
        const needed = requiredRatio(size, bold);
        if (ratio + 0.05 < needed) {
          findings.push(
            draftFromElement(element, `Contrast ratio ${ratio.toFixed(2)}:1 is below ${needed}:1 for "${text.slice(0, 40)}".`),
          );
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "a11y-presentation-table",
      category: "a11y",
      severity: "warning",
      title: "Layout table missing presentation role",
      summary: "Tables used for layout should be marked role=\"presentation\".",
      rationale: "Screen readers otherwise announce layout tables as data tables.",
      fix: "Add role=\"presentation\" to layout tables. Use th and a caption for real data tables.",
    },
    (ctx) => {
      const findings = [];
      for (const table of findElements(ctx.parsed, "table")) {
        const role = (getAttr(table, "role") ?? "").toLowerCase();
        const hasHeader = table.childNodes.some(function walk(node): boolean {
          if (isElement(node) && node.tagName === "th") return true;
          if ("childNodes" in node) return node.childNodes.some(walk);
          return false;
        });
        if (hasHeader) continue;
        if (role !== "presentation" && role !== "none") {
          findings.push(draftFromElement(table, "Layout table is missing role=\"presentation\"."));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "a11y-generic-link-text",
      category: "a11y",
      severity: "warning",
      title: "Generic link text",
      summary: "Link text should describe the destination.",
      rationale: "Screen reader users often navigate by a list of links, where \"click here\" is meaningless.",
      fix: "Use specific text such as \"Read the shipping policy\".",
    },
    (ctx) =>
      findElements(ctx.parsed, "a")
        .filter((anchor) => /^(click here|here|read more|more|link|learn more)$/i.test(textContent(anchor).replace(/\s+/g, " ").trim()))
        .map((anchor) => draftFromElement(anchor, "Link text is too generic.")),
  ),
  defineRule(
    {
      id: "a11y-small-font",
      category: "a11y",
      severity: "warning",
      title: "Text smaller than 12px",
      summary: "Body and footer text below 12px is hard to read.",
      rationale: "Small type fails many readers on mobile and after client scaling.",
      fix: "Use at least 14px for body copy and 12px for legal footer text.",
    },
    (ctx) => {
      const findings = [];
      for (const element of ctx.parsed.elements) {
        if (isHidden(ctx, element)) continue;
        const text = directText(element);
        if (text.length < 8) continue;
        const size = parseFontSize(computedStyle(ctx, element).fontSize ?? styleMap(element).get("font-size"));
        if (size !== undefined && size > 0 && size < 12) {
          findings.push(draftFromElement(element, `Text size ${size}px is smaller than 12px.`));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "a11y-image-only",
      category: "a11y",
      severity: "warning",
      title: "Image-only email",
      summary: "An email made almost entirely of images fails when images are blocked.",
      rationale: "Many clients block images by default, leaving a blank message.",
      fix: "Keep the headline, offer, and call to action as live text.",
    },
    (ctx) => {
      const images = findElements(ctx.parsed, "img").filter((image) => {
        const width = Number(getAttr(image, "width") ?? "99");
        return width !== 1;
      });
      const text = ctx.parsed.elements
        .filter((element) => !["style", "script", "title", "head"].includes(element.tagName) && !isHidden(ctx, element))
        .map((element) =>
          element.childNodes
            .filter((child) => child.nodeName === "#text" && "value" in child)
            .map((child) => ("value" in child ? child.value : ""))
            .join(""),
        )
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (images.length > 0 && text.length < 40) {
        return [draftFromOffset(ctx, 0, "Email has images but almost no live text.")];
      }
      return [];
    },
  ),
  defineRule(
    {
      id: "a11y-reading-order",
      category: "a11y",
      severity: "warning",
      title: "Reading order may not match visual order",
      summary: "Absolute positioning, flex order, or CSS floats can scramble reading order.",
      rationale: "Screen readers follow source order, not the visual layout.",
      fix: "Keep source order aligned with the intended reading order, and use tables rather than floats for columns.",
    },
    (ctx) => {
      const findings = [];
      if (/position\s*:\s*(absolute|fixed)/i.test(ctx.source) || /(?:^|[;{\s])order\s*:/i.test(ctx.source)) {
        findings.push(draftFromOffset(ctx, 0, "Positioning or CSS order can change visual order without changing reading order."));
      }
      const floated = ctx.parsed.elements.filter((element) => /float\s*:\s*(left|right)/i.test(getAttr(element, "style") ?? ""));
      if (floated.length >= 2) {
        findings.push(draftFromElement(floated[0]!, "Multiple floated elements can produce a reading order that differs from the visual columns."));
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "a11y-data-table-headers",
      category: "a11y",
      severity: "warning",
      title: "Data table without headers",
      summary: "A table that is not presentational should identify header cells.",
      rationale: "Without th, screen readers cannot associate values with columns.",
      fix: "Add th cells, or mark the table role=\"presentation\" if it is only for layout.",
    },
    (ctx) => {
      const findings = [];
      for (const table of findElements(ctx.parsed, "table")) {
        const role = (getAttr(table, "role") ?? "").toLowerCase();
        if (role === "presentation" || role === "none") continue;
        const hasTh = table.childNodes.some(function walk(node): boolean {
          if ("tagName" in node && (node as { tagName: string }).tagName === "th") return true;
          if ("childNodes" in node) return node.childNodes.some(walk);
          return false;
        });
        if (!hasTh) {
          findings.push(draftFromElement(table, "Table is not marked presentational and has no header cells."));
        }
      }
      return findings;
    },
  ),
];
