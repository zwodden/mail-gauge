import { buildLineIndex, locationAt, type OffsetLocation } from "../locations.js";

export interface MsoBlock {
  condition: string;
  kind: "mso" | "not-mso" | "other";
  start: number;
  end: number;
  innerStart: number;
  innerEnd: number;
  inner: string;
  location: OffsetLocation;
}

export interface MsoScan {
  blocks: MsoBlock[];
  unbalanced: Array<{ message: string; offset: number }>;
  msoOnlyRanges: Array<{ start: number; end: number }>;
  notMsoRanges: Array<{ start: number; end: number }>;
}

// A condition cannot contain another bracket-delimited opener. The disjoint
// marker pattern consumes complete markers once, including revealed closers.
const CONDITIONAL_MARKER = /<!--\[if(\s[^[\]]*)\]>(?:<!-->)?|<!--<!\[endif\]-->|<!\[endif\]-->/gi;

function classify(condition: string): MsoBlock["kind"] {
  const normalized = condition.replace(/\s+/g, " ").trim().toLowerCase();
  if (normalized === "!mso" || normalized.startsWith("!mso ") || normalized.includes("!mso")) {
    return "not-mso";
  }
  if (/\bmso\b/.test(normalized) || /\bgte mso\b/.test(normalized) || /\bIE\b/i.test(condition)) {
    return "mso";
  }
  return "other";
}

interface Marker {
  index: number;
  length: number;
  kind: "open" | "close";
  condition?: string;
}

export function scanMso(source: string): MsoScan {
  const blocks: MsoBlock[] = [];
  const unbalanced: Array<{ message: string; offset: number }> = [];
  const markers: Marker[] = [];
  const lineStarts = buildLineIndex(source);
  for (const match of source.matchAll(CONDITIONAL_MARKER)) {
    const index = match.index;
    if (match[1] !== undefined) {
      markers.push({ index, length: match[0].length, kind: "open", condition: match[1].trimStart() });
    } else if (source.slice(Math.max(0, index - 4), index) !== "<!--") {
      markers.push({ index, length: match[0].length, kind: "close" });
    }
  }

  const stack: Marker[] = [];
  for (const marker of markers) {
    if (marker.kind === "open") {
      stack.push(marker);
      continue;
    }
    const open = stack.pop();
    if (!open) {
      unbalanced.push({
        message: "Found <![endif]--> without a matching <!--[if ...]> conditional.",
        offset: marker.index,
      });
      continue;
    }
    const innerStart = open.index + open.length;
    const innerEnd = marker.index;
    blocks.push({
      condition: open.condition ?? "",
      kind: classify(open.condition ?? ""),
      start: open.index,
      end: marker.index + marker.length,
      innerStart,
      innerEnd,
      inner: source.slice(innerStart, innerEnd),
      location: locationAt(source, open.index, lineStarts),
    });
  }
  for (const open of stack) {
    unbalanced.push({
      message: `MSO conditional <!--[if ${open.condition}]> is missing a closing <![endif]-->.`,
      offset: open.index,
    });
  }

  return {
    blocks,
    unbalanced,
    msoOnlyRanges: blocks.filter((block) => block.kind === "mso").map((block) => ({ start: block.start, end: block.end })),
    notMsoRanges: blocks.filter((block) => block.kind === "not-mso").map((block) => ({ start: block.start, end: block.end })),
  };
}

export function offsetInRanges(offset: number, ranges: Array<{ start: number; end: number }>): boolean {
  return ranges.some((range) => offset >= range.start && offset < range.end);
}

export function maskMsoOnly(source: string, scan: MsoScan): string {
  if (scan.msoOnlyRanges.length === 0) {
    return source;
  }
  const chars = source.split("");
  for (const range of scan.msoOnlyRanges) {
    for (let i = range.start; i < range.end && i < chars.length; i += 1) {
      if (chars[i] !== "\n") {
        chars[i] = " ";
      }
    }
  }
  return chars.join("");
}
