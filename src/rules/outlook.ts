import { defineRule, draftFromElement, draftFromOffset, styleMap } from "./helpers.js";
import { findElements, getAttr, type HtmlElement } from "../parse/html.js";
import type { Rule } from "../types.js";

export const outlookRules: Rule[] = [
  defineRule(
    {
      id: "outlook-mso-unbalanced",
      category: "outlook",
      severity: "error",
      title: "Unbalanced MSO conditionals",
      summary: "Every <!--[if mso]> needs a matching <![endif]-->.",
      rationale: "A broken conditional can hide content from every client or leak Outlook-only markup.",
      fix: "Pair each opening conditional with the correct closer, including the downlevel-hidden form <!--<![endif]-->.",
    },
    (ctx) =>
      ctx.mso.unbalanced.map((issue) => draftFromOffset(ctx, issue.offset, issue.message)),
  ),
  defineRule(
    {
      id: "outlook-vml-outside-mso",
      category: "outlook",
      severity: "error",
      title: "VML outside an MSO conditional",
      summary: "VML must be wrapped so non-Outlook clients never see it.",
      rationale: "Other clients ignore or mishandle v: elements, and the markup still counts toward Gmail clipping.",
      fix: "Wrap VML in <!--[if mso]> ... <![endif]-->.",
    },
    (ctx) => {
      const findings = [];
      const pattern = /<v:[a-z]+\b/gi;
      for (const match of ctx.source.matchAll(pattern)) {
        const offset = match.index ?? 0;
        const inside = ctx.mso.msoOnlyRanges.some((range) => offset >= range.start && offset < range.end);
        if (!inside) {
          findings.push(draftFromOffset(ctx, offset, "VML element is not inside an Outlook conditional."));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "outlook-vml-namespace",
      category: "outlook",
      severity: "error",
      title: "VML namespace missing",
      summary: "VML requires xmlns:v=\"urn:schemas-microsoft-com:vml\".",
      rationale: "Without the namespace, Outlook treats v:rect as an unknown HTML tag.",
      fix: "Add xmlns:v=\"urn:schemas-microsoft-com:vml\" on <html> or on each VML element.",
    },
    (ctx) => {
      if (!/<v:[a-z]+\b/i.test(ctx.source)) return [];
      if (/xmlns:v\s*=\s*["']urn:schemas-microsoft-com:vml["']/i.test(ctx.source)) return [];
      return [draftFromOffset(ctx, ctx.source.search(/<v:/i), "VML is used without the urn:schemas-microsoft-com:vml namespace.")];
    },
  ),
  defineRule(
    {
      id: "outlook-div-layout",
      category: "outlook",
      severity: "warning",
      title: "Div-based layout",
      summary: "Classic Outlook is unreliable with div layout, width, and margin.",
      rationale: "The Word engine expects tables for multi-column and fixed-width email layout.",
      fix: "Use nested tables with role=\"presentation\" for structure.",
    },
    (ctx) => {
      const tables = findElements(ctx.parsed, "table").length;
      const divs = findElements(ctx.parsed, "div");
      const layoutDivs = divs.filter((div) => {
        const style = styleMap(div);
        return style.has("width") || style.has("max-width") || (getAttr(div, "class") ?? "").length > 0;
      });
      if (tables === 0 && layoutDivs.length > 0) {
        return [draftFromElement(layoutDivs[0]!, "Layout uses divs and no tables, which classic Outlook will not honour.")];
      }
      return [];
    },
  ),
  defineRule(
    {
      id: "outlook-button-padding",
      category: "outlook",
      severity: "warning",
      title: "Padded link button without Outlook fallback",
      summary: "Padding on <a> is ignored by classic Outlook, so buttons collapse.",
      rationale: "A bulletproof button needs a padded table cell or VML roundrect for Outlook desktop.",
      fix: "Put the padding on a <td>, or add a VML button inside an MSO conditional.",
    },
    (ctx) => {
      const findings = [];
      const hasVmlButton = /<v:roundrect\b/i.test(ctx.source);
      for (const anchor of findElements(ctx.parsed, "a")) {
        const style = styleMap(anchor);
        const padding = style.get("padding") ?? style.get("padding-top") ?? style.get("padding-left");
        const background = style.get("background") ?? style.get("background-color");
        if (padding && background && !hasVmlButton) {
          const parent = anchor.parentNode;
          const parentIsTd = parent && "tagName" in parent && parent.tagName === "td" && /padding/i.test(getAttr(parent, "style") ?? "");
          if (!parentIsTd) {
            findings.push(draftFromElement(anchor, "Button link uses padding that classic Outlook will ignore."));
          }
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "outlook-max-width",
      category: "outlook",
      severity: "warning",
      title: "max-width without Outlook ghost table",
      summary: "Classic Outlook ignores max-width, so a fluid container can stretch full width.",
      rationale: "A 600px ghost table inside <!--[if mso]> keeps the layout constrained.",
      fix: "Wrap the container in an MSO conditional table with an explicit width.",
    },
    (ctx) => {
      const containerMax = ctx.parsed.elements.find((element) => {
        if (!["table", "div"].includes(element.tagName)) return false;
        const style = getAttr(element, "style") ?? "";
        const max = style.match(/max-width\s*:\s*(\d+)px/i);
        return Boolean(max && Number(max[1]) >= 480);
      });
      if (!containerMax) return [];
      const hasGhost = ctx.mso.blocks.some((block) => block.kind === "mso" && /<table\b/i.test(block.inner) && /width\s*=/i.test(block.inner));
      if (hasGhost) return [];
      return [draftFromElement(containerMax, "Container max-width is used without an Outlook ghost table.")];
    },
  ),
  defineRule(
    {
      id: "outlook-border-radius",
      category: "outlook",
      severity: "warning",
      title: "Rounded button without an Outlook fallback",
      summary: "Classic Outlook ignores border-radius, so a rounded CTA renders as a square.",
      rationale: "Word-based Outlook desktop does not paint CSS border-radius. A button that looks rounded in Apple Mail becomes a square block in Outlook unless a VML roundrect or another Outlook fallback is present.",
      fix: "Use a bulletproof button: keep the rounded CSS for modern clients, and add a VML v:roundrect inside an <!--[if mso]> conditional for Outlook desktop.",
      limitations: "Only CTA or button-like links and cells are reported. A rounded card or image is not treated as a button. If the email already contains v:roundrect, the rule assumes an Outlook fallback is present.",
    },
    (ctx) => {
      if (/<v:roundrect\b/i.test(ctx.source)) return [];
      const findings = [];
      for (const element of ctx.parsed.elements) {
        if (!hasBorderRadius(element)) continue;
        if (!isButtonLike(element)) continue;
        findings.push(draftFromElement(element, "Rounded button has no Outlook VML fallback and will render square in Outlook desktop."));
      }
      return findings;
    },
  ),
];

function hasBorderRadius(element: HtmlElement): boolean {
  const style = element.attrs.find((attr) => attr.name.toLowerCase() === "style")?.value ?? "";
  const match = style.match(/border-radius\s*:\s*([^;]+)/i);
  if (!match) return false;
  const value = (match[1] ?? "").replace(/!important/i, "").trim().toLowerCase();
  return Boolean(value) && value !== "0" && value !== "0px";
}

function isButtonLike(element: HtmlElement): boolean {
  const className = element.attrs.find((attr) => attr.name.toLowerCase() === "class")?.value ?? "";
  const role = element.attrs.find((attr) => attr.name.toLowerCase() === "role")?.value ?? "";
  if (/\b(btn|button|cta)\b/i.test(className) || role.toLowerCase() === "button") return true;
  if (element.tagName === "a") {
    const style = element.attrs.find((attr) => attr.name.toLowerCase() === "style")?.value ?? "";
    return /background|padding|border-radius/i.test(style);
  }
  if (element.tagName === "td" || element.tagName === "th") {
    const style = element.attrs.find((attr) => attr.name.toLowerCase() === "style")?.value ?? "";
    const bgcolor = element.attrs.some((attr) => attr.name.toLowerCase() === "bgcolor");
    const filled = bgcolor || /background/i.test(style);
    return filled && containsLink(element);
  }
  return false;
}

function containsLink(element: HtmlElement): boolean {
  return element.childNodes.some(function walk(node): boolean {
    if ("tagName" in node && (node as { tagName: string }).tagName === "a") return true;
    if ("childNodes" in node) return node.childNodes.some(walk);
    return false;
  });
}
