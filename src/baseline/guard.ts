import { createHash } from "node:crypto";

export interface Baseline {
  file: string;
  contentHash: string;
  structureHash: string;
  links: string[];
  visualHash?: string;
}

function hrefs(html: string): string[] {
  return [...html.matchAll(/\bhref\s*=\s*["']([^"']+)["']/gi)].map((match) => match[1]!.replace(/&amp;/g, "&")).sort();
}

// This is hash normalization, not HTML sanitization. Keep the legacy
// normalization of complete comments, without repeatedly scanning suffixes.
function removeComments(html: string): string {
  const chunks: string[] = [];
  let cursor = 0;
  for (;;) {
    const start = html.indexOf("<!--", cursor);
    if (start < 0) break;
    const end = html.indexOf("-->", start + 4);
    if (end < 0) break;
    chunks.push(html.slice(cursor, start));
    cursor = end + 3;
  }
  chunks.push(html.slice(cursor));
  return chunks.join("");
}

function structure(html: string): string {
  return removeComments(html)
    .replace(/\s+/g, " ")
    .replace(/>\s+</g, "><")
    .replace(/\b(?:href|src)\s*=\s*["'][^"']*["']/gi, "")
    .trim();
}

export function hashText(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function createBaseline(file: string, html: string, visualHash?: string): Baseline {
  return {
    file,
    contentHash: hashText(html),
    structureHash: hashText(structure(html)),
    links: hrefs(html),
    visualHash,
  };
}

export function compareBaseline(baseline: Baseline, html: string, visualHash?: string): string[] {
  const findings: string[] = [];
  const current = createBaseline(baseline.file, html, visualHash);
  if (current.structureHash !== baseline.structureHash) {
    findings.push("HTML structure changed from the approved baseline.");
  }
  const before = baseline.links.join("\n");
  const after = current.links.join("\n");
  if (before !== after) {
    findings.push("Links changed from the approved baseline.");
  }
  if (baseline.visualHash && visualHash && baseline.visualHash !== visualHash) {
    findings.push("Visual screenshot hash changed from the approved baseline.");
  }
  if (findings.length === 0 && current.contentHash !== baseline.contentHash) {
    findings.push("Content changed, but structure and links match the approved baseline.");
  }
  return findings;
}
