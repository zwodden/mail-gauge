import { parse } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";

type Node = DefaultTreeAdapterMap["node"];
type Category = "structure" | "copy" | "links" | "images" | "styles" | "comments";
export interface BaselineDifference {
  category: Category;
  before: number;
  after: number;
}
export interface VersionReview {
  identical: boolean;
  differences: BaselineDifference[];
  beforeBytes: number;
  afterBytes: number;
}

/** Ordered static signals; no URL is fetched and HTML is never rendered. */
function signals(html: string): Record<Category, string[]> {
  const result: Record<Category, string[]> = { structure: [], copy: [], links: [], images: [], styles: [], comments: [] };
  const root = parse(html);
  const stack: (Node | { close: string })[] = [root];
  while (stack.length) {
    const node = stack.pop()!;
    if ("close" in node) {
      result.structure.push("/" + node.close);
      continue;
    }
    if ("tagName" in node) {
      const tag = node.tagName;
      const link = tag === "a" || tag === "area";
      const image = tag === "img" || tag === "source";
      const attrs = node.attrs.map(({name, value, namespace, prefix}) => [namespace ?? "", prefix ?? "", name, value]);
      const structural = attrs.filter((attr) => attr[2] !== "style" && !(link && attr[2] === "href") && !(image && ["src", "srcset"].includes(attr[2]!)));
      structural.sort((a,b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
      result.structure.push(JSON.stringify([node.namespaceURI, tag, structural]));
      stack.push({close:tag});
      if (link) {
        const href = node.attrs.find((attr) => attr.name === "href");
        if (href) result.links.push(href.value);
      }
      if (image) result.images.push(JSON.stringify(attrs.filter((attr) => ["src", "srcset"].includes(attr[2]!)).sort((a,b) => a[2]!.localeCompare(b[2]!))));
      const style = node.attrs.find((attr) => attr.name === "style");
      if (style) result.styles.push(JSON.stringify([tag, result.structure.length, style.value]));
      if (tag === "style") {
        const css = node.childNodes.map((child) => "value" in child ? child.value : "").join("");
        result.styles.push(JSON.stringify([tag, result.structure.length, css]));
        continue;
      }
      if (tag === "script") {
        result.structure.push(JSON.stringify(["script-content", node.childNodes.map((child) => "value" in child ? child.value : "").join("")]));
        continue;
      }
      if (tag === "template" && "content" in node) {
        stack.push(node.content);
      }
    }
    if (node.nodeName === "#documentType" && "name" in node) result.structure.push(JSON.stringify(["doctype", node.name, node.publicId, node.systemId]));
    if (node.nodeName === "#comment" && "data" in node) result.comments.push(node.data);
    if (node.nodeName === "#text" && "value" in node) {
      const value = node.value.replace(/\s+/g, " ");
      if (value.trim()) result.copy.push(value);
    }
    if ("childNodes" in node) {
      for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]!);
    }
  }
  return result;
}

export function compareApprovedVersion(approved: string, current: string): VersionReview {
  const beforeBytes = new TextEncoder().encode(approved).length;
  const afterBytes = new TextEncoder().encode(current).length;
  if (approved === current) return { identical: true, differences: [], beforeBytes, afterBytes };
  const before = signals(approved);
  const after = signals(current);
  const differences: BaselineDifference[] = [];
  for (const category of Object.keys(before) as Category[]) {
    const a = before[category];
    const b = after[category];
    if (a.length !== b.length || a.some((value, i) => value !== b[i])) {
      differences.push({category, before:a.length, after:b.length});
    }
  }
  return { identical: false, differences, beforeBytes, afterBytes };
}
