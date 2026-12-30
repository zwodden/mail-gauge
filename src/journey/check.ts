import { parse } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";

export interface JourneyStep {
  file: string;
  subject?: string;
  html: string;
  links?: string[];
  offer?: string;
}

export interface JourneyFinding {
  file: string;
  message: string;
}

/** Parse real anchors and decoded body text; comments and inert markup are ignored. */
function inspect(html: string) {
  const document = parse(html);
  const links = new Set<string>();
  const fragments: string[] = [];
  const blockTags = new Set(["address", "article", "aside", "blockquote", "br", "div", "footer", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "li", "main", "ol", "p", "section", "table", "td", "th", "tr", "ul"]);
  const stack: Array<DefaultTreeAdapterMap["node"] | "space"> = [document];
  while (stack.length) {
    const node = stack.pop()!;
    if (node === "space") { fragments.push(" "); continue; }
    if ("tagName" in node) {
      if (["head", "script", "style", "template", "noscript"].includes(node.tagName)) continue;
      if (blockTags.has(node.tagName)) { fragments.push(" "); stack.push("space"); }
      if (node.tagName === "a" || node.tagName === "area") {
        const href = node.attrs.find((attr) => attr.name === "href")?.value.trim();
        if (href) links.add(href);
      }
    }
    if (node.nodeName === "#text" && "value" in node) fragments.push(node.value);
    if ("childNodes" in node) {
      for (let index = node.childNodes.length - 1; index >= 0; index--) stack.push(node.childNodes[index]!);
    }
  }
  return { links: [...links], text: fragments.join("").replace(/\s+/g, " ") };
}

/** Match a URL destination and required query pairs, never an arbitrary string prefix. */
function matches(actual: string, expected: string): boolean {
  if (actual === expected) return true;
  try {
    const a = new URL(actual);
    const e = new URL(expected);
    if (!["http:", "https:"].includes(e.protocol) || a.origin !== e.origin ||
      a.pathname !== e.pathname || a.username !== e.username || a.password !== e.password ||
      (e.hash && a.hash !== e.hash)) return false;
    // Permit extra tracking parameters but reject conflicting values for required keys,
    // including duplicates whose multiplicity differs from the expected URL.
    for (const key of new Set(e.searchParams.keys())) {
      const actualValues = a.searchParams.getAll(key).sort();
      const expectedValues = e.searchParams.getAll(key).sort();
      if (actualValues.length !== expectedValues.length || actualValues.some((value, i) => value !== expectedValues[i])) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function checkJourney(steps: JourneyStep[], options: { consistentOffers?: boolean } = {}): JourneyFinding[] {
  const findings: JourneyFinding[] = [];
  const subjects = new Map<string, string>();
  const planned = steps.map((step) => [...new Set((step.links ?? []).map((link) => link.trim()).filter(Boolean))]);
  for (const step of steps) {
    const subject = (step.subject ?? "").trim().replace(/\s+/g, " ").toLowerCase();
    if (subject) {
      const previous = subjects.get(subject);
      if (previous !== undefined) {
        findings.push({ file: step.file, message: `Subject repeats the subject from ${previous}.` });
      } else {
        subjects.set(subject, step.file);
      }
    }
  }

  for (const [index, step] of steps.entries()) {
    const { links, text } = inspect(step.html);
    const own = planned[index]!;
    for (const expected of own) {
      if (!links.some((href) => matches(href, expected))) {
        findings.push({ file: step.file, message: `Step is missing its own link: ${expected}` });
      }
    }
    for (const [other, foreignLinks] of planned.entries()) {
      if (other === index) continue;
      for (const foreign of foreignLinks) {
        if (own.includes(foreign)) continue;
        if (links.some((href) => matches(href, foreign))) {
          findings.push({ file: step.file, message: `Step links to ${foreign}, which belongs to ${steps[other]!.file}.` });
        }
      }
    }
    const offer = step.offer?.trim().replace(/\s+/g, " ");
    if (offer && !text.includes(offer)) {
      findings.push({ file: step.file, message: `Step is missing offer "${offer}".` });
    }
  }

  const offers = steps.map((step) => step.offer?.trim().replace(/\s+/g, " ")).filter((offer): offer is string => Boolean(offer));
  if (options.consistentOffers !== false && new Set(offers).size > 1) {
    findings.push({ file: steps[0]!.file, message: `Journey offers are inconsistent: ${[...new Set(offers)].join(", ")}.` });
  }
  return findings;
}
