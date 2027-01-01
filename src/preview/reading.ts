import { parse } from "parse5";
import { getAttr, isElement, type HtmlNode } from "../parse/html.js";

const blockTags = new Set(["h1", "h2", "h3", "h4", "h5", "h6", "p", "a", "li", "td", "th"]);
function hidden(node: HtmlNode): boolean {
  if (!isElement(node)) return false;
  return ["style", "script", "template", "head"].includes(node.tagName)
    || getAttr(node, "hidden") !== undefined
    || /(?:^|;)\s*display\s*:\s*none\b/i.test(getAttr(node, "style") ?? "");
}

/** Text-only approximation, not a browser accessibility tree or sanitizer. */
export function readingOrder(html: string): string[] {
  const order: string[] = [];
  const stack: Array<{node: HtmlNode; exit?: boolean}> = [{node: parse(html)}];
  let parts: string[] = [];
  let depth = 0;
  const flush = () => {
    const text = parts.join(" ").replace(/\s+/g, " ").trim();
    if (text) order.push(text);
    parts = [];
  };
  while (stack.length) {
    const {node, exit} = stack.pop()!;
    if (exit) {
      depth -= 1;
      if (!depth) flush();
      continue;
    }
    if (hidden(node)) continue;
    if (isElement(node)) {
      if (node.tagName === "img") {
        flush();
        const alt = getAttr(node, "alt");
        order.push(alt ? `Image: ${alt}` : "Image: missing alt text");
        continue;
      }
      if (blockTags.has(node.tagName)) {
        depth += 1;
        stack.push({node, exit: true});
      }
    }
    if (depth && node.nodeName === "#text" && "value" in node) parts.push(node.value);
    if ("childNodes" in node) {
      for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push({node: node.childNodes[i]!});
    }
  }
  return order;
}

/** Replace only parsed image tags, maintaining the source of all other markup. */
export function imagesOffPreview(html: string): string {
  const replacements: Array<{start: number; end: number; value: string}> = [];
  const stack: HtmlNode[] = [parse(html, {sourceCodeLocationInfo: true})];
  while (stack.length) {
    const node = stack.pop()!;
    if (isElement(node) && node.tagName === "img" && node.sourceCodeLocation) {
      const {startOffset: start, endOffset: end} = node.sourceCodeLocation;
      const alt = getAttr(node, "alt");
      // The output includes original HTML: alt text must not create new markup.
      const escaped = alt?.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
      replacements.push({start, end, value: escaped ? `[image: ${escaped}]` : "[image: missing alt text]"});
    }
    if ("childNodes" in node) {
      for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]!);
    }
  }
  replacements.sort((a,b) => a.start - b.start);
  let cursor = 0;
  const chunks: string[] = [];
  for (const replacement of replacements) {
    if (replacement.start < cursor) continue;
    chunks.push(html.slice(cursor, replacement.start), replacement.value);
    cursor = replacement.end;
  }
  chunks.push(html.slice(cursor));
  return chunks.join("");
}
