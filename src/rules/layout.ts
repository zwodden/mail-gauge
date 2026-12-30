import { defineRule, draftFromElement, draftFromOffset, styleMap } from "./helpers.js";
import { findElements, getAttr, type HtmlElement } from "../parse/html.js";
import type { Rule } from "../types.js";

function schemeTokens(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[\s,]+/)
    .map((token) => token.trim())
    .filter((token) => token && token !== "only" && token !== "normal");
}

function declaresLightOnly(ctx: { parsed: { elements: HtmlElement[] }; source: string }): boolean {
  const declared: string[] = [];
  for (const element of ctx.parsed.elements) {
    if (element.tagName !== "meta") continue;
    const name = (getAttr(element, "name") ?? "").toLowerCase();
    if (name !== "color-scheme" && name !== "supported-color-schemes") continue;
    declared.push(...schemeTokens(getAttr(element, "content") ?? ""));
  }
  for (const match of ctx.source.matchAll(/color-scheme\s*:\s*([^;}{]+)/gi)) {
    declared.push(...schemeTokens(match[1] ?? ""));
  }
  if (declared.length === 0) return false;
  return declared.includes("light") && !declared.includes("dark");
}

function pixelWidth(raw: string | undefined): number | undefined {
  const match = (raw ?? "").trim().match(/^(\d+)(px)?$/i);
  return match ? Number(match[1]) : undefined;
}

function isLogoOrIcon(image: HtmlElement): boolean {
  const haystack = `${getAttr(image, "alt") ?? ""} ${getAttr(image, "src") ?? ""} ${getAttr(image, "class") ?? ""}`;
  return /\b(logo|icon|social|spacer|avatar|badge)\b/i.test(haystack);
}

function needsFluidImage(image: HtmlElement, styleWidth: string | undefined): boolean {
  const attrWidth = (getAttr(image, "width") ?? "").trim();
  const cssWidth = (styleWidth ?? "").trim();
  if (attrWidth === "100%" || cssWidth === "100%") return true;
  const width = pixelWidth(attrWidth) ?? pixelWidth(cssWidth);
  if (width !== undefined && width <= 300) return false;
  if (width !== undefined && width < 480) return false;
  if (width === undefined && isLogoOrIcon(image)) return false;
  return true;
}

export const layoutRules: Rule[] = [
  defineRule(
    {
      id: "dark-color-scheme",
      category: "dark-mode",
      severity: "warning",
      title: "Missing color-scheme meta",
      summary: "Declare supported colour schemes so clients do not invert the email blindly.",
      rationale: "Apple Mail and Outlook.com use color-scheme and supported-color-schemes when deciding how to apply dark mode.",
      fix: "Add <meta name=\"color-scheme\" content=\"light dark\"> and <meta name=\"supported-color-schemes\" content=\"light dark\">.",
    },
    (ctx) => {
      const metas = findElements(ctx.parsed, "meta");
      const has = metas.some((meta) => {
        const name = (getAttr(meta, "name") ?? "").toLowerCase();
        return name === "color-scheme" || name === "supported-color-schemes";
      });
      if (has || /(?:^|[;{\s])color-scheme\s*:/i.test(ctx.source)) return [];
      return [draftFromOffset(ctx, 0, "No color-scheme meta tag or CSS color-scheme declaration was found.")];
    },
  ),
  defineRule(
    {
      id: "dark-prefers-scheme",
      category: "dark-mode",
      severity: "warning",
      title: "No prefers-color-scheme styles",
      summary: "Without a dark-mode media query, clients invent their own inversion. A light-only color-scheme is treated as an intentional opt-out.",
      rationale: "Automatic inversion often turns logos into unreadable blocks and drops brand colours.",
      fix: "Add @media (prefers-color-scheme: dark) rules for background, text, and logo swaps, or declare color-scheme: light if the email must stay light.",
      limitations: "Gmail removes prefers-color-scheme queries. Outlook.com uses [data-ogsc] and [data-ogsb] instead. A light-only declaration is reported as info because Gmail and Outlook may still invert the email. A missing dark-mode query is otherwise a warning, not a send blocker.",
    },
    (ctx) => {
      if (/prefers-color-scheme/i.test(ctx.source)) return [];
      if (declaresLightOnly(ctx)) {
        return [
          draftFromOffset(
            ctx,
            0,
            "This email intentionally opts out of dark mode with color-scheme: light. Gmail and Outlook may still invert it.",
            { severity: "info" },
          ),
        ];
      }
      return [draftFromOffset(ctx, 0, "No prefers-color-scheme media query was found.")];
    },
  ),
  defineRule(
    {
      id: "responsive-media-query",
      category: "responsive",
      severity: "warning",
      title: "No responsive media query",
      summary: "A fixed desktop layout needs a small-screen media query.",
      rationale: "Without one, a 600px table overflows a phone viewport.",
      fix: "Add @media only screen and (max-width: 620px) rules that make the container fluid.",
      limitations: "Hybrid and fluid layouts that already use width:100% with max-width do not need a media query. Classic Outlook ignores media queries; keep the desktop table layout safe on its own.",
    },
    (ctx) => {
      if (/@media[^{]*\b(?:max-width|min-width)\b/i.test(ctx.source)) return [];
      const fluid =
        /max-width\s*:\s*\d+px/i.test(ctx.source) &&
        (/width\s*:\s*100%/i.test(ctx.source) || /width\s*=\s*["']100%["']/i.test(ctx.source) || /max-width\s*:\s*100%/i.test(ctx.source));
      if (fluid) return [];
      const fixed = ctx.parsed.elements.some((element) => {
        const width = getAttr(element, "width") ?? "";
        return /^\d{3,}$/.test(width) && Number(width) > 480;
      });
      if (!fixed) return [];
      return [draftFromOffset(ctx, 0, "A fixed-width layout has no small-screen media query or fluid max-width fallback.")];
    },
  ),
  defineRule(
    {
      id: "responsive-fixed-width",
      category: "responsive",
      severity: "warning",
      title: "Fixed width wider than a phone",
      summary: "Elements wider than 480px need a fluid fallback.",
      rationale: "A hard 600px width causes horizontal scrolling on mobile if nothing overrides it.",
      fix: "Pair the fixed width with max-width:100% and a media query that sets width:100%.",
    },
    (ctx) => {
      const findings = [];
      const hasFluid = /max-width\s*:\s*100%/i.test(ctx.source) || /@media\b/i.test(ctx.source);
      if (hasFluid) return [];
      for (const element of ctx.parsed.elements) {
        const widthAttr = getAttr(element, "width");
        const styleWidth = styleMap(element).get("width");
        const raw = widthAttr ?? styleWidth ?? "";
        const px = raw.match(/^(\d+)(px)?$/);
        if (px && Number(px[1]) > 480) {
          findings.push(draftFromElement(element, `Fixed width ${px[1]}px has no fluid or media-query fallback.`));
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "responsive-image-max-width",
      category: "responsive",
      severity: "warning",
      title: "Image missing fluid max-width",
      summary: "Wide images should be allowed to shrink on small screens. Small fixed-size logos and icons are skipped.",
      rationale: "A wide image without max-width:100% overflows the viewport. A 160px logo or a 24px icon already fits a phone.",
      fix: "Add style=\"max-width:100%; height:auto;\" to images that are 480px or wider, or that use width=\"100%\". Keep width and height attributes for Outlook.",
      limitations: "Images with a fixed width of 300px or less, and logos or icons at that size, are not reported. Images with no width are reported because their intrinsic size may be wide.",
    },
    (ctx) => {
      const findings = [];
      for (const image of findElements(ctx.parsed, "img")) {
        const style = styleMap(image);
        if ((style.get("max-width") ?? "").includes("100%")) continue;
        if (!needsFluidImage(image, style.get("width"))) continue;
        findings.push(draftFromElement(image, "Image has no max-width:100% fluid fallback."));
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "size-base64",
      category: "size",
      severity: "warning",
      title: "Embedded base64 image",
      summary: "Base64 images inflate HTML and are blocked by several clients.",
      rationale: "They count toward Gmail clipping and often fail to display in Outlook and Gmail.",
      fix: "Host the image at an https URL.",
    },
    (ctx) => {
      const findings = [];
      for (const image of findElements(ctx.parsed, "img")) {
        const src = getAttr(image, "src") ?? "";
        if (/^data:image\//i.test(src)) {
          findings.push(draftFromElement(image, "Image is embedded as a data URI."));
        }
      }
      return findings;
    },
  ),
];
