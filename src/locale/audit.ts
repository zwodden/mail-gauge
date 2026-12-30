import { parse } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";
import { pageText } from "../landing/facts.js";

export interface LocaleIssue {
  file: string;
  message: string;
}

const RTL = new Set(["ar", "he", "fa", "ur", "yi"]);
type Node = DefaultTreeAdapterMap["node"];

function documentSignals(html: string): { lang?: string; dir?: string; links: Set<string>; numbers: string; copy: string } {
  const root = parse(html, { sourceCodeLocationInfo: true });
  const stack: Node[] = [root];
  let lang: string | undefined;
  let dir: string | undefined;
  const links = new Set<string>();
  while (stack.length) {
    const node = stack.pop()!;
    if ("tagName" in node) {
      if (node.tagName === "html") {
        lang = node.attrs.find((item) => item.name === "lang")?.value.trim().toLowerCase();
        dir = node.attrs.find((item) => item.name === "dir")?.value.trim().toLowerCase();
      }
      if (node.tagName === "a" || node.tagName === "area") {
        const href = node.attrs.find((item) => item.name === "href")?.value;
        if (href) links.add(href);
      }
    }
    if ("childNodes" in node) for (const child of node.childNodes) stack.push(child);
  }
  const copy = pageText(html);
  const numbers = [...copy.matchAll(/(?:[$€£₹]\s?\d[\d,.]*)|(?:\d+(?:[.,]\d+)?%)/g)]
    .map((match) => match[0].replace(/\s+/g, "").replace(/[.,]+$/, "")).sort().join("|");
  return { lang, dir, links, numbers, copy };
}

function visibleSentences(copy: string): string[] {
  return [...new Set(copy.split(/[.!?。！？]/).map((part) => part.trim()).filter((part) => part.length >= 24))];
}

export function auditLocales(variants: Array<{ file: string; html: string }>, sourceFile?: string): LocaleIssue[] {
  if (variants.length < 2) return [{ file: variants[0]?.file ?? "locale", message: "Localisation audit needs at least two language variants." }];
  const source = variants.find((item) => item.file === sourceFile) ?? variants[0]!;
  const sourceSignals = documentSignals(source.html);
  const sourceLanguage = sourceSignals.lang?.split("-")[0];
  const sourceSentences = visibleSentences(sourceSignals.copy);
  const issues: LocaleIssue[] = [];
  for (const variant of variants) {
    const signals = variant === source ? sourceSignals : documentSignals(variant.html);
    const { lang, dir, links, numbers, copy } = signals;
    const language = lang?.split("-")[0];
    if (!lang) issues.push({ file: variant.file, message: "Language variant is missing html lang." });
    if (language && RTL.has(language) && dir !== "rtl") issues.push({ file: variant.file, message: `Language ${lang} should set dir="rtl".` });
    if (language && !RTL.has(language) && dir === "rtl") issues.push({ file: variant.file, message: `Language ${lang} should not set dir="rtl".` });
    if (variant === source) continue;
    for (const link of sourceSignals.links) {
      if (!links.has(link)) issues.push({ file: variant.file, message: `Missing link present in ${source.file}: ${link}` });
    }
    for (const link of links) {
      if (!sourceSignals.links.has(link)) issues.push({ file: variant.file, message: `Extra link not present in ${source.file}: ${link}` });
    }
    if (numbers !== sourceSignals.numbers) {
      issues.push({ file: variant.file, message: `Prices or numbers differ from ${source.file}: ${sourceSignals.numbers || "(none)"} vs ${numbers || "(none)"}.` });
    }
    // Regional variants sharing a language can intentionally reuse copy.
    if (sourceLanguage && language && sourceLanguage !== language) {
      for (const sentence of sourceSentences) {
        if (copy.includes(sentence)) issues.push({ file: variant.file, message: `Untranslated leftover from ${source.file}: "${sentence.slice(0, 80)}"` });
      }
    }
  }
  return issues;
}
