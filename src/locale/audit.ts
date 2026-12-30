export interface LocaleIssue {
  file: string;
  message: string;
}

const RTL = new Set(["ar", "he", "fa", "ur", "yi"]);

function attr(html: string, name: string): string | undefined {
  const match = html.match(new RegExp(`<html\\b[^>]*\\b${name}\\s*=\\s*["']([^"']+)["']`, "i"));
  return match?.[1];
}

function hrefs(html: string): string[] {
  return [...html.matchAll(/\bhref\s*=\s*["']([^"']+)["']/gi)].map((match) => match[1]!.replace(/&amp;/g, "&"));
}

function numbers(html: string): string[] {
  const text = html.replace(/<[^>]+>/g, " ");
  return [...text.matchAll(/(?:[$€£]\s?\d[\d,.]*)|(?:\d+(?:[.,]\d+)?%)/g)].map((match) => match[0].replace(/\s+/g, ""));
}

function visibleSentences(html: string): string[] {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .split(/[.!?]/)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter((part) => part.length >= 24);
}

export function auditLocales(variants: Array<{ file: string; html: string }>, sourceFile?: string): LocaleIssue[] {
  if (variants.length < 2) {
    return [{ file: variants[0]?.file ?? "locale", message: "Localisation audit needs at least two language variants." }];
  }
  const source = variants.find((item) => item.file === sourceFile) ?? variants[0]!;
  const issues: LocaleIssue[] = [];
  const sourceLinks = new Set(hrefs(source.html));
  const sourceNumbers = numbers(source.html).sort().join("|");
  const sourceSentences = visibleSentences(source.html);

  for (const variant of variants) {
    const lang = attr(variant.html, "lang")?.toLowerCase();
    const dir = attr(variant.html, "dir")?.toLowerCase();
    const language = lang?.split("-")[0];
    if (!lang) {
      issues.push({ file: variant.file, message: "Language variant is missing html lang." });
    }
    if (language && RTL.has(language) && dir !== "rtl") {
      issues.push({ file: variant.file, message: `Language ${lang} should set dir="rtl".` });
    }
    if (language && !RTL.has(language) && dir === "rtl") {
      issues.push({ file: variant.file, message: `Language ${lang} should not set dir="rtl".` });
    }
    if (variant.file === source.file) continue;

    const links = new Set(hrefs(variant.html));
    for (const link of sourceLinks) {
      if (!links.has(link)) issues.push({ file: variant.file, message: `Missing link present in ${source.file}: ${link}` });
    }
    for (const link of links) {
      if (!sourceLinks.has(link)) issues.push({ file: variant.file, message: `Extra link not present in ${source.file}: ${link}` });
    }
    const variantNumbers = numbers(variant.html).sort().join("|");
    if (variantNumbers !== sourceNumbers) {
      issues.push({
        file: variant.file,
        message: `Prices or numbers differ from ${source.file}: ${sourceNumbers || "(none)"} vs ${variantNumbers || "(none)"}.`,
      });
    }
    for (const sentence of sourceSentences) {
      if (variant.html.includes(sentence)) {
        issues.push({ file: variant.file, message: `Untranslated leftover from ${source.file}: "${sentence.slice(0, 80)}"` });
      }
    }
  }
  return issues;
}
