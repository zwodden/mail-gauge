import * as parse5 from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";
import { parseDeclarations, parseStylesheet, type CssScan } from "./css.js";

export type HtmlDocument = DefaultTreeAdapterMap["document"];
export type HtmlElement = DefaultTreeAdapterMap["element"];
export type HtmlNode = DefaultTreeAdapterMap["node"];
export type HtmlChild = DefaultTreeAdapterMap["childNode"];

export interface ParsedHtml {
  document: HtmlDocument;
  elements: HtmlElement[];
  comments: Array<{ data: string; line: number; column: number }>;
  css: CssScan;
  inlineStyles: Array<{ element: HtmlElement; style: string }>;
}

export function isElement(node: HtmlNode): node is HtmlElement {
  return "tagName" in node && typeof (node as HtmlElement).tagName === "string";
}

export function getAttr(element: HtmlElement, name: string): string | undefined {
  const found = element.attrs.find((attr) => attr.name.toLowerCase() === name.toLowerCase());
  return found?.value;
}

export function hasAttr(element: HtmlElement, name: string): boolean {
  return element.attrs.some((attr) => attr.name.toLowerCase() === name.toLowerCase());
}

export function locationOf(element: HtmlElement): { line: number; column: number; endLine?: number; endColumn?: number } {
  const loc = element.sourceCodeLocation;
  if (!loc) {
    return { line: 1, column: 1 };
  }
  return {
    line: loc.startLine,
    column: loc.startCol,
    endLine: loc.endLine,
    endColumn: loc.endCol,
  };
}

export function walk(node: HtmlNode, visit: (node: HtmlNode) => void): void {
  visit(node);
  if ("childNodes" in node) {
    for (const child of node.childNodes) {
      walk(child, visit);
    }
  }
}

export function textContent(node: HtmlNode): string {
  if (node.nodeName === "#text" && "value" in node) {
    return node.value;
  }
  if (!("childNodes" in node)) {
    return "";
  }
  return node.childNodes.map((child) => textContent(child)).join("");
}

export function parseHtml(source: string): ParsedHtml {
  const document = parse5.parse(source, { sourceCodeLocationInfo: true });
  const elements: HtmlElement[] = [];
  const comments: Array<{ data: string; line: number; column: number }> = [];
  const styleChunks: string[] = [];
  const inlineStyles: Array<{ element: HtmlElement; style: string }> = [];

  walk(document, (node) => {
    if (node.nodeName === "#comment" && "data" in node) {
      comments.push({
        data: node.data,
        line: node.sourceCodeLocation?.startLine ?? 1,
        column: node.sourceCodeLocation?.startCol ?? 1,
      });
    }
    if (!isElement(node)) {
      return;
    }
    elements.push(node);
    if (node.tagName === "style") {
      styleChunks.push(textContent(node));
    }
    const style = getAttr(node, "style");
    if (style) {
      inlineStyles.push({ element: node, style });
    }
  });

  const css = parseStylesheet(styleChunks.join("\n"));
  for (const inline of inlineStyles) {
    css.rules.push({
      selectors: [],
      declarations: parseDeclarations(inline.style),
      source: "inline",
      raw: inline.style,
    });
  }

  return { document, elements, comments, css, inlineStyles };
}

export function findElements(parsed: ParsedHtml, tagName: string): HtmlElement[] {
  return parsed.elements.filter((element) => element.tagName === tagName);
}

export function closestElement(element: HtmlElement, predicate: (node: HtmlElement) => boolean): HtmlElement | undefined {
  let current: HtmlNode | null | undefined = element.parentNode;
  while (current) {
    if (isElement(current) && predicate(current)) {
      return current;
    }
    current = "parentNode" in current ? current.parentNode : undefined;
  }
  return undefined;
}

export function ancestors(element: HtmlElement): HtmlElement[] {
  const list: HtmlElement[] = [];
  let current: HtmlNode | null | undefined = element.parentNode;
  while (current) {
    if (isElement(current)) {
      list.push(current);
    }
    current = "parentNode" in current ? current.parentNode : undefined;
  }
  return list;
}
