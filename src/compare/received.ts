import { parse } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";

export interface CompareChange {
  kind: "link" | "tag" | "css" | "token" | "size";
  message: string;
}

const TOKEN = /\{\{[^}]+\}\}|\{%[^%]+%\}|\*\|[^|]+\|\*|%%[^%]+%%|~~eloqua[\s\S]*?~~|\$\{?[A-Za-z][\w.]*\}?/g;
type Node = DefaultTreeAdapterMap["node"];

function signals(html: string) {
  const root = parse(html);
  const stack: Node[] = [root];
  const links = new Set<string>();
  const tags = new Set<string>();
  const styles = new Set<string>();
  const tokens = new Set<string>();
  function addTokens(text: string) {
    for (const match of text.matchAll(TOKEN)) tokens.add(match[0]);
  }
  while (stack.length) {
    const node = stack.pop()!;
    if ("tagName" in node) {
      tags.add(node.tagName);
      if (node.tagName === "a" || node.tagName === "area") {
        const href = node.attrs.find((attr) => attr.name === "href")?.value;
        if (href) links.add(href);
      }
      if (node.tagName === "style") {
        const text = node.childNodes.map((child) => "value" in child ? child.value : "").join("").replace(/\s+/g, " ").trim();
        if (text) styles.add(text);
      }
      for (const attr of node.attrs) addTokens(attr.value);
    }
    if (node.nodeName === "#text" && "value" in node) addTokens(node.value);
    if ("childNodes" in node) for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]!);
  }
  return { links, tags, styles, tokens };
}

/** Only associate a possible wrapper when its parsed query contains the complete original URL. */
function wrappedDestinations(hrefs: Set<string>): Map<string, string> {
  const wrapped = new Map<string, string>();
  for (const href of hrefs) {
    try {
      const candidate = new URL(href);
      if (candidate.protocol !== "https:" && candidate.protocol !== "http:") continue;
      for (const value of candidate.searchParams.values()) {
        if (/^https?:\/\//i.test(value) && !wrapped.has(value)) wrapped.set(value, href);
      }
    } catch {
      // Relative, opaque, or malformed values are not verified redirects.
    }
  }
  return wrapped;
}

export function compareSourceAndReceived(source: string, received: string): CompareChange[] {
  const changes: CompareChange[] = [];
  const original = signals(source);
  const actual = signals(received);
  const wrappers = wrappedDestinations(actual.links);
  const matchedWrappers = new Set<string>();
  for (const href of original.links) {
    if (actual.links.has(href)) continue;
    const wrapped = wrappers.get(href);
    if (wrapped) {
      matchedWrappers.add(wrapped);
      changes.push({ kind: "link", message: `Possible wrapped link (original URL found in query): ${href} -> ${wrapped}` });
    } else {
      changes.push({ kind: "link", message: `Source link is missing from the received message: ${href}` });
    }
  }
  for (const href of actual.links) {
    if (!original.links.has(href) && !matchedWrappers.has(href)) {
      changes.push({ kind: "link", message: `Received-only link; review whether intended: ${href}` });
    }
  }

  for (const tag of ["style", "link", "script", "video", "form"]) {
    if (original.tags.has(tag) && !actual.tags.has(tag)) {
      changes.push({ kind: "tag", message: `Received message no longer contains <${tag}>.` });
    }
  }
  for (const block of original.styles) {
    if (!actual.styles.has(block)) {
      changes.push({ kind: "css", message: "A source <style> block is missing or was rewritten in the received message." });
      break;
    }
  }
  for (const token of actual.tokens) {
    changes.push({ kind: "token", message: `Token-like text remains in the received message: ${token}` });
  }

  const sourceBytes = new TextEncoder().encode(source).length;
  const receivedBytes = new TextEncoder().encode(received).length;
  if (receivedBytes > sourceBytes) {
    changes.push({ kind: "size", message: `Received HTML is ${receivedBytes} bytes, ${receivedBytes - sourceBytes} bytes larger than the source.` });
  }
  if (receivedBytes > 102_400) {
    changes.push({ kind: "size", message: `Received HTML is ${receivedBytes} bytes, above the 102400-byte Gmail clipping risk heuristic.` });
  }
  return changes;
}
