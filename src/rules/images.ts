import { allHrefs, defineRule, draftFromElement, isTemplateUrl, styleMap } from "./helpers.js";
import { findElements, getAttr, hasAttr, type HtmlElement } from "../parse/html.js";
import type { Rule } from "../types.js";

export const imageRules: Rule[] = [
  defineRule(
    {
      id: "img-alt",
      category: "images",
      severity: "error",
      title: "Missing alt text",
      summary: "Every image needs an alt attribute.",
      rationale: "Images are blocked by default in many clients, so alt text is the only content recipients see.",
      fix: "Add descriptive alt text, or alt=\"\" if the image is decorative.",
    },
    (ctx) =>
      findElements(ctx.parsed, "img")
        .filter((image) => !hasAttr(image, "alt"))
        .map((image) => draftFromElement(image, "Image is missing an alt attribute.")),
  ),
  defineRule(
    {
      id: "img-alt-filename",
      category: "images",
      severity: "warning",
      title: "Alt text looks like a filename",
      summary: "Alt text should describe the image, not repeat the file name.",
      rationale: "hero_final_v3.png is useless when images are blocked.",
      fix: "Replace the filename with a short description of the image.",
    },
    (ctx) =>
      findElements(ctx.parsed, "img")
        .filter((image) => /\.(png|jpe?g|gif|webp|svg)$/i.test((getAttr(image, "alt") ?? "").trim()))
        .map((image) => draftFromElement(image, "Alt text looks like a filename.")),
  ),
  defineRule(
    {
      id: "img-src",
      category: "images",
      severity: "error",
      title: "Missing image source",
      summary: "An img needs a src.",
      rationale: "A missing src renders as a broken image and empty alt context.",
      fix: "Set src to an absolute https URL or a cid: reference.",
    },
    (ctx) =>
      findElements(ctx.parsed, "img")
        .filter((image) => !(getAttr(image, "src") ?? "").trim())
        .map((image) => draftFromElement(image, "Image is missing a src.")),
  ),
  defineRule(
    {
      id: "img-relative",
      category: "images",
      severity: "error",
      title: "Relative image URL",
      summary: "Images must use absolute URLs.",
      rationale: "Email clients cannot resolve /images/logo.png.",
      fix: "Host the image and use an https URL, or cid: for embedded MIME parts.",
    },
    (ctx) =>
      findElements(ctx.parsed, "img")
        .filter((image) => {
          const loc = image.sourceCodeLocation;
          const raw = loc ? ctx.source.slice(loc.startOffset, loc.endOffset) : "";
          const parsedSrc = (getAttr(image, "src") ?? "").trim();
          const src = (/^x+$/i.test(parsedSrc) ? raw.match(/src\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i)?.slice(2).find(Boolean) ?? parsedSrc : parsedSrc).trim();
          if (!src || isTemplateUrl(src) || /^(https?:|cid:|data:)/i.test(src) || src.startsWith("//")) return false;
          return true;
        })
        .map((image) => draftFromElement(image, "Image src is relative.")),
  ),
  defineRule(
    {
      id: "img-http",
      category: "images",
      severity: "warning",
      title: "Insecure image URL",
      summary: "Images should load over https.",
      rationale: "http images are blocked as mixed content in several webmail clients.",
      fix: "Serve the image over https.",
    },
    (ctx) =>
      findElements(ctx.parsed, "img")
        .filter((image) => /^http:\/\//i.test(getAttr(image, "src") ?? ""))
        .map((image) => draftFromElement(image, "Image src uses http.")),
  ),
  defineRule(
    {
      id: "img-dimensions",
      category: "images",
      severity: "warning",
      title: "Image missing width or height",
      summary: "Classic Outlook uses the width attribute when CSS width is ignored.",
      rationale: "Without a width attribute, Outlook can render the image at its intrinsic size and break the layout.",
      fix: "Set a width attribute that matches the displayed size. Height is recommended, and height:auto is fine in CSS.",
      limitations: "A missing height attribute alone is not reported when width is present.",
    },
    (ctx) =>
      findElements(ctx.parsed, "img")
        .filter((image) => !hasAttr(image, "width"))
        .map((image) => draftFromElement(image, "Image is missing a width attribute.")),
  ),
  defineRule(
    {
      id: "img-risky-format",
      category: "images",
      severity: "warning",
      title: "Risky image format",
      summary: "WebP, AVIF, and SVG are unsupported in several major clients.",
      rationale: "Outlook desktop and some Gmail configurations will not show these formats.",
      fix: "Use PNG, JPEG, or GIF, and offer modern formats only as progressive enhancement.",
    },
    (ctx) =>
      findElements(ctx.parsed, "img")
        .filter((image) => /\.(webp|avif|svg)(\?|$)/i.test(getAttr(image, "src") ?? ""))
        .map((image) => draftFromElement(image, "Image format is not widely supported in email.")),
  ),
  defineRule(
    {
      id: "img-display-block",
      category: "images",
      severity: "info",
      title: "Image not set to display:block",
      summary: "Inline images, including display:inline-block, can leave a gap underneath in several clients.",
      rationale: "The gap appears as a mysterious white strip under logos and heroes. display:inline-block on an image inside a table cell still leaves that gap in Outlook and several webmail clients.",
      fix: "Add style=\"display:block;\" to images.",
    },
    (ctx) =>
      findElements(ctx.parsed, "img")
        .filter((image) => (styleMap(image).get("display") ?? "").replace(/\s*!important$/i, "").trim() !== "block")
        .map((image) => {
          const display = (styleMap(image).get("display") ?? "").replace(/\s*!important$/i, "").trim();
          const message =
            display === "inline-block"
              ? "Image uses display:inline-block, which can leave a gap in a table cell."
              : "Image is missing display:block.";
          return draftFromElement(image, message);
        }),
  ),
  defineRule(
    {
      id: "img-src-unencoded",
      category: "links",
      severity: "warning",
      title: "Unencoded characters in an image or link URL",
      summary: "Image and link URLs must percent-encode spaces and characters such as parentheses.",
      rationale: "A raw space or parenthesis can truncate the URL, break tracking rewrites, or make the asset fail to load. ESP asset names often contain spaces or parentheses.",
      fix: "Percent-encode the URL. A space becomes %20, ( becomes %28, and ) becomes %29.",
    },
    (ctx) => {
      const findings: ReturnType<typeof draftFromElement>[] = [];
      const check = (element: HtmlElement, url: string, kind: string) => {
        const issue = unencodedUrlIssue(url);
        if (!issue) return;
        findings.push(draftFromElement(element, `${kind} URL contains ${issue}: ${url}`));
      };
      for (const image of findElements(ctx.parsed, "img")) {
        check(image, getAttr(image, "src") ?? "", "Image");
      }
      for (const { element, href } of allHrefs(ctx)) {
        check(element, href, "Link");
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "img-protocol-relative",
      category: "images",
      severity: "error",
      title: "Protocol-relative image URL",
      summary: "Image URLs that start with // cannot resolve in email.",
      rationale: "There is no page protocol to inherit.",
      fix: "Use an https URL.",
    },
    (ctx) =>
      findElements(ctx.parsed, "img")
        .filter((image) => (getAttr(image, "src") ?? "").trim().startsWith("//"))
        .map((image) => draftFromElement(image, "Image src is protocol-relative.")),
  ),
  defineRule(
    {
      id: "img-tracking-pixel",
      category: "images",
      severity: "info",
      title: "Possible tracking pixel",
      summary: "A 1×1 image is usually an open tracker.",
      rationale: "This is informational: confirm the pixel is intended and disclosed.",
      fix: "Keep the pixel if required, and mention tracking in the privacy notice.",
    },
    (ctx) =>
      findElements(ctx.parsed, "img")
        .filter((image) => {
          const width = getAttr(image, "width");
          const height = getAttr(image, "height");
          return (width === "1" && height === "1") || /track|open\.gif|pixel/i.test(getAttr(image, "src") ?? "");
        })
        .map((image) => draftFromElement(image, "Image looks like a tracking pixel.")),
  ),
];

function unencodedUrlIssue(url: string): string | undefined {
  const value = url.trim();
  if (!value || isTemplateUrl(value) || /^(mailto:|tel:|sms:|cid:|data:|#)/i.test(value)) return undefined;
  if (/\s/.test(value)) return "a raw space";
  if (/[()]/.test(value)) return "unencoded parentheses";
  if (/[<>[\]{}|\\^`]/.test(value)) return "unencoded characters";
  return undefined;
}

