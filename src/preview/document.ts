import { parse, serialize } from "parse5";
import { isElement, type HtmlNode } from "../parse/html.js";

// Use the same passive document in the playground, layout checker and local webmail.
// Parse without a browser so parsing itself cannot load remote resources.
const blocked = new Set([
  "base", "link", "meta", "script", "noscript", "template", "iframe", "frame", "frameset",
  "object", "embed", "applet", "portal", "audio", "video", "source", "track", "svg", "math",
  "plaintext", "xmp", "noembed", "noframes", "fencedframe",
]);
const passive = /^(?:id|class|style|dir|lang|role|aria-[a-z-]+|data-[a-z0-9_-]+|title|hidden|alt|width|height|align|valign|bgcolor|color|face|size|border|cellpadding|cellspacing|colspan|rowspan|nowrap|scope|media|type|value|checked|disabled|start|reversed|open)$/;
const policy = "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'; frame-src 'none'";

function clean(node: HtmlNode, depth: number): void {
  if (!("childNodes" in node)) return;
  if (depth > 256) throw new Error("Preview exceeds the nesting limit.");
  node.childNodes = node.childNodes.filter((child) => {
    if (!isElement(child)) return child.nodeName === "#text";
    if (child.namespaceURI !== "http://www.w3.org/1999/xhtml" || blocked.has(child.tagName)) return false;
    child.attrs = child.attrs.filter(({ name, value }) =>
      passive.test(name) || (child.tagName === "img" && name === "src" &&
        /^data:image\/(?:png|gif|jpeg|webp|avif);base64,/i.test(value))
    );
    if (child.tagName === "form") child.tagName = child.nodeName = "div";
    clean(child, depth + 1);
    return true;
  });
}

export function previewDocument(html: string, scheme?: "light" | "dark"): string {
  const doc = parse(html);
  clean(doc, 0);
  const theme = scheme === "light" || scheme === "dark"
    ? `<meta name="color-scheme" content="${scheme}"><style>:root{color-scheme:${scheme}}</style>` : "";
  // The trusted preamble always precedes the serialized tree, even for malformed input.
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="no-referrer">${theme}${serialize(doc)}`;
}
