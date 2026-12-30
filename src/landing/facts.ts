import { parse } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";
import type { CampaignBrief } from "../types.js";

type Node = DefaultTreeAdapterMap["node"];
const SOFT_404 = /\b(?:404|page not found|not found|no longer available|doesn't exist|does not exist)\b/i;
const PRICE = /[$€£₹]\s?\d[\d,.]*/g;
const DATE = /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:,\s+\d{4})?\b/gi;
const NON_COPY = new Set(["head", "script", "style", "template", "noscript"]);
const BLOCK = new Set(["address","article","aside","blockquote","br","dd","div","dl","dt","footer","form","h1","h2","h3","h4","h5","h6","header","hr","li","main","nav","ol","p","section","table","td","th","tr","ul"]);

function normalize(value: string): string {
  return value.replace(/\s+/g," ").trim();
}

/** Extract static body copy; not a CSS or browser visibility engine. */
export function pageText(html: string): string {
  const root = parse(html);
  const stack: Array<Node | string> = [root];
  const parts: string[] = [];
  while (stack.length) {
    const node = stack.pop()!;
    if (typeof node === "string") { parts.push(node); continue; }
    if ("tagName" in node) {
      if (NON_COPY.has(node.tagName)) continue;
      const attrs = node.attrs;
      if (attrs.some((attr) => attr.name === "hidden") ||
          attrs.some((attr) => attr.name === "style" && /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\b/i.test(attr.value))) continue;
      if (BLOCK.has(node.tagName)) { parts.push(" "); stack.push(" "); }
    }
    if (node.nodeName === "#text" && "value" in node) parts.push(node.value);
    if ("childNodes" in node) {
      for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]!);
    }
  }
  return normalize(parts.join(""));
}

function prices(text: string): string[] {
  return [...text.matchAll(PRICE)].map((match) => match[0].replace(/\s+/g, "").replace(/[.,]+$/, ""));
}

export function expectedLandingFacts(html: string, brief?: CampaignBrief): string[] {
  const copy = pageText(html);
  const facts = new Set<string>();
  for (const value of [...(brief?.prices ?? []), ...(brief?.offerCodes ?? []), ...(brief?.dates ?? []).map((item) => typeof item === "string" ? item : item.text)]) {
    const fact = normalize(value);
    if (fact) facts.add(fact);
  }
  for (const price of prices(copy)) facts.add(price);
  for (const match of copy.matchAll(DATE)) facts.add(match[0]);
  return [...facts];
}

function containsLiteral(text: string, fact: string): boolean {
  // An offer code or date must not be a substring of a different code/date.
  let start = 0;
  for (;;) {
    const index = text.indexOf(fact, start);
    if (index === -1) return false;
    const before = text[index - 1] ?? "";
    const after = text[index + fact.length] ?? "";
    const isWord = (char: string) => /[\p{L}\p{N}_]/u.test(char);
    if (!(isWord(fact[0] ?? "") && isWord(before)) && !(isWord(fact.at(-1) ?? "") && isWord(after))) return true;
    start = index + fact.length;
  }
}

export interface LandingContentMatch {
  facts: Array<{ value: string; present: boolean }>;
  soft404: boolean;
}

export function compareLandingContent(emailHtml: string, landingHtml: string, brief?: CampaignBrief): LandingContentMatch {
  const text = pageText(landingHtml);
  const knownPrices = new Set(prices(text));
  const facts = expectedLandingFacts(emailHtml, brief).map((value) => ({
    value,
    present: /^[$€£₹]\s?\d[\d,.]*$/.test(value)
      ? knownPrices.has(value.replace(/\s+/g, "").replace(/[.,]+$/, ""))
      : containsLiteral(text, value),
  }));
  return { facts, soft404: SOFT_404.test(text) };
}
