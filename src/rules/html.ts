import { defineRule, draftFromElement, draftFromOffset, visibleCopy } from "./helpers.js";
import { findUnbalancedTags } from "../parse/tags.js";
import { findElements, getAttr, hasAttr, textContent } from "../parse/html.js";
import { isHidden } from "../style/cascade.js";
import type { Rule } from "../types.js";

export const htmlRules: Rule[] = [
  defineRule(
    {
      id: "html-doctype",
      category: "html",
      severity: "warning",
      title: "Missing HTML doctype",
      summary: "The document should start with <!DOCTYPE html>.",
      rationale: "Without a doctype, some clients fall into quirks mode and change table and image layout.",
      fix: "Add <!DOCTYPE html> as the first line of the template.",
    },
    (ctx) => {
      if (/<!DOCTYPE\s+html/i.test(ctx.source)) return [];
      return [draftFromOffset(ctx, 0, "Document is missing <!DOCTYPE html>.")];
    },
  ),
  defineRule(
    {
      id: "html-lang",
      category: "html",
      severity: "warning",
      title: "Missing html lang",
      summary: "The root html element needs a lang attribute.",
      rationale: "Screen readers and translation tools use lang to choose pronunciation and language.",
      fix: "Set <html lang=\"en\"> or the language of the email.",
    },
    (ctx) => {
      const html = findElements(ctx.parsed, "html")[0];
      if (!html) {
        return [draftFromOffset(ctx, 0, "No <html> element was found.")];
      }
      const lang = getAttr(html, "lang") ?? getAttr(html, "xml:lang");
      if (!lang || !lang.trim()) {
        return [draftFromElement(html, "The <html> element is missing a lang attribute.")];
      }
      return [];
    },
  ),
  defineRule(
    {
      id: "html-charset",
      category: "html",
      severity: "error",
      title: "Missing character encoding",
      summary: "Declare UTF-8 with a charset meta tag.",
      rationale: "Without a charset, clients may misread punctuation, names, and non-ASCII personalisation.",
      fix: "Add <meta charset=\"utf-8\"> inside <head>.",
    },
    (ctx) => {
      const metas = findElements(ctx.parsed, "meta");
      const hasCharset = metas.some((meta) => {
        const charset = getAttr(meta, "charset");
        const httpEquiv = getAttr(meta, "http-equiv");
        const content = getAttr(meta, "content") ?? "";
        return Boolean(charset) || (/content-type/i.test(httpEquiv ?? "") && /charset=/i.test(content));
      });
      if (hasCharset) return [];
      return [draftFromOffset(ctx, 0, "No character encoding is declared.")];
    },
  ),
  defineRule(
    {
      id: "html-title",
      category: "html",
      severity: "warning",
      title: "Missing document title",
      summary: "A <title> helps accessibility and some webmail previews.",
      rationale: "Assistive tech and forwarded web views use the title as the document name.",
      fix: "Add a concise <title> that matches the campaign.",
    },
    (ctx) => {
      const title = findElements(ctx.parsed, "title")[0];
      if (title && textContent(title).trim()) return [];
      return [draftFromOffset(ctx, 0, "The email has no usable <title>.")];
    },
  ),
  defineRule(
    {
      id: "html-viewport",
      category: "html",
      severity: "warning",
      title: "Missing viewport meta",
      summary: "Mobile clients need a viewport declaration for predictable scaling.",
      rationale: "Without width=device-width, some mobile clients shrink or overflow the layout.",
      fix: "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">.",
    },
    (ctx) => {
      const viewport = findElements(ctx.parsed, "meta").some((meta) => (getAttr(meta, "name") ?? "").toLowerCase() === "viewport");
      if (viewport) return [];
      return [draftFromOffset(ctx, 0, "No viewport meta tag was found.")];
    },
  ),
  defineRule(
    {
      id: "html-duplicate-id",
      category: "html",
      severity: "error",
      title: "Duplicate id attributes",
      summary: "Each id must be unique. Every duplicate occurrence is reported.",
      rationale: "Duplicate ids break fragment links, accessibility relationships, and some ESP editors.",
      fix: "Give every id a unique value.",
    },
    (ctx) => {
      const groups = new Map<string, typeof ctx.parsed.elements>();
      for (const element of ctx.parsed.elements) {
        const id = getAttr(element, "id");
        if (!id) continue;
        const list = groups.get(id) ?? [];
        list.push(element);
        groups.set(id, list);
      }
      const findings = [];
      for (const [id, elements] of groups) {
        if (elements.length < 2) continue;
        const lines = elements.map((element) => element.sourceCodeLocation?.startLine ?? 1);
        for (const element of elements) {
          findings.push(
            draftFromElement(
              element,
              `Duplicate id "${id}" appears ${elements.length} times, on lines ${lines.join(", ")}.`,
            ),
          );
        }
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "html-unbalanced-tags",
      category: "html",
      severity: "error",
      title: "Unbalanced HTML tags",
      summary: "Structural tags must be opened and closed in order.",
      rationale: "A missing </table> or </td> can collapse the layout in Outlook and Gmail.",
      fix: "Close every structural tag in the reverse order it was opened.",
      limitations: "Optional HTML end tags such as </p>, </li>, </td>, and </tr> are allowed. Unclosed table, div, anchor, and similar structural tags are still reported.",
    },
    (ctx) => findUnbalancedTags(ctx.masked).map((issue) => ({ message: issue.message, line: issue.line, column: issue.column })),
  ),
  defineRule(
    {
      id: "html-dir",
      category: "html",
      severity: "warning",
      title: "RTL text without dir",
      summary: "Right-to-left text needs dir=\"rtl\" on html or a wrapping element.",
      rationale: "Without dir, punctuation and mixed LTR/RTL strings render in the wrong order.",
      fix: "Set dir=\"rtl\" on <html> or on the element that contains the RTL copy.",
    },
    (ctx) => {
      const rtl = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/.test(textContent(ctx.parsed.document));
      if (!rtl) return [];
      const html = findElements(ctx.parsed, "html")[0];
      const hasDir =
        (html && (getAttr(html, "dir") ?? "").toLowerCase() === "rtl") ||
        ctx.parsed.elements.some((element) => (getAttr(element, "dir") ?? "").toLowerCase() === "rtl");
      if (hasDir) return [];
      return [draftFromOffset(ctx, 0, "Right-to-left characters are present but no dir=\"rtl\" was found.")];
    },
  ),
  defineRule(
    {
      id: "html-form",
      category: "html",
      severity: "error",
      title: "Form elements in email",
      summary: "Forms, inputs, and buttons are stripped or inert in most clients.",
      rationale: "Gmail and others remove form controls, so the interaction silently disappears.",
      fix: "Link to a landing page instead of embedding a form.",
      limitations: "AMP for Email forms are reported because most clients still strip them. AMP runtime behaviour is not simulated.",
    },
    (ctx) => {
      const tags = new Set(["form", "input", "select", "textarea", "button"]);
      return ctx.parsed.elements
        .filter((element) => tags.has(element.tagName))
        .map((element) => draftFromElement(element, `<${element.tagName}> is not reliable in email.`));
    },
  ),
  defineRule(
    {
      id: "html-iframe",
      category: "html",
      severity: "error",
      title: "iframe, embed, or object",
      summary: "Embedded browsing contexts are blocked in email.",
      rationale: "Clients strip iframe, embed, and object, leaving a blank hole.",
      fix: "Replace the embed with a linked image or a hosted page.",
    },
    (ctx) =>
      ctx.parsed.elements
        .filter((element) => ["iframe", "embed", "object"].includes(element.tagName))
        .map((element) => draftFromElement(element, `<${element.tagName}> will be removed by most email clients.`)),
  ),
  defineRule(
    {
      id: "html-video-audio",
      category: "html",
      severity: "warning",
      title: "Video or audio element",
      summary: "Native video and audio play in only a few clients.",
      rationale: "Outlook and many webmail clients ignore <video> and <audio>.",
      fix: "Use an animated GIF or a poster image that links to the hosted video, and keep a fallback.",
    },
    (ctx) =>
      ctx.parsed.elements
        .filter((element) => element.tagName === "video" || element.tagName === "audio")
        .map((element) => draftFromElement(element, `<${element.tagName}> is unsupported in several major clients.`)),
  ),
  defineRule(
    {
      id: "html-base",
      category: "html",
      severity: "error",
      title: "Base URL tag",
      summary: "<base> changes how every relative URL is resolved and is unsafe in email.",
      rationale: "Clients and security filters treat <base> inconsistently, which can rewrite links.",
      fix: "Remove <base> and use absolute https URLs.",
    },
    (ctx) => findElements(ctx.parsed, "base").map((element) => draftFromElement(element, "<base> should not be used in email.")),
  ),
  defineRule(
    {
      id: "html-meta-refresh",
      category: "html",
      severity: "error",
      title: "Meta refresh redirect",
      summary: "A refresh redirect is a phishing signal and is stripped by clients.",
      rationale: "Automatic redirects hide the destination and are blocked by most webmail clients.",
      fix: "Remove the refresh meta tag and link to the destination directly.",
    },
    (ctx) =>
      findElements(ctx.parsed, "meta")
        .filter((meta) => (getAttr(meta, "http-equiv") ?? "").toLowerCase() === "refresh")
        .map((meta) => draftFromElement(meta, "Meta refresh redirects are not allowed in email.")),
  ),
  defineRule(
    {
      id: "html-nested-anchor",
      category: "html",
      severity: "error",
      title: "Nested links",
      summary: "An anchor inside another anchor is invalid and clicks become unpredictable.",
      rationale: "Clients repair nested links differently, so the wrong URL can open.",
      fix: "Keep a single <a> around each clickable region.",
    },
    (ctx) => {
      const findings = [];
      const open: number[] = [];
      const source = ctx.source.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\n]/g, " "));
      const pattern = /<\/?a\b[^>]*>/gi;
      for (const match of source.matchAll(pattern)) {
        const tag = match[0];
        const index = match.index ?? 0;
        if (/^<\//.test(tag)) {
          open.pop();
          continue;
        }
        if (/\/>$/.test(tag)) {
          continue;
        }
        if (open.length > 0) {
          findings.push(draftFromOffset(ctx, index, "Nested <a> elements are invalid."));
        }
        open.push(index);
      }
      return findings;
    },
  ),
  defineRule(
    {
      id: "html-role-note",
      category: "a11y",
      severity: "info",
      title: "ARIA usage note",
      summary: "Reports aria-hidden on visible content that still contains text. Hidden preheaders are ignored.",
      rationale: "aria-hidden removes content from assistive tech even when it remains visible.",
      fix: "Use aria-hidden only on decorative elements with no readable text.",
      limitations: "A preheader that is already hidden with display:none, max-height:0, or mso-hide is not reported.",
    },
    (ctx) => {
      const findings = [];
      for (const element of ctx.parsed.elements) {
        if ((getAttr(element, "aria-hidden") ?? "").toLowerCase() !== "true") continue;
        if (isHidden(ctx, element) || hasAttr(element, "hidden")) continue;
        const text = visibleCopy(textContent(element));
        if (text.length > 20) {
          findings.push(draftFromElement(element, "Visible text is marked aria-hidden=\"true\"."));
        }
      }
      return findings;
    },
  ),
];
