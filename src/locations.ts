export interface OffsetLocation {
  line: number;
  column: number;
}

export function buildLineIndex(source: string): number[] {
  const starts = [0];
  for (let i = 0; i < source.length; i += 1) {
    if (source.charCodeAt(i) === 10) {
      starts.push(i + 1);
    }
  }
  return starts;
}

export function locationAt(source: string, offset: number, lineStarts?: number[]): OffsetLocation {
  const starts = lineStarts ?? buildLineIndex(source);
  let low = 0;
  let high = starts.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const start = starts[mid] ?? 0;
    const next = starts[mid + 1] ?? source.length + 1;
    if (offset < start) {
      high = mid - 1;
    } else if (offset >= next) {
      low = mid + 1;
    } else {
      return { line: mid + 1, column: offset - start + 1 };
    }
  }
  return { line: 1, column: 1 };
}

export function snippetAt(source: string, line: number, radius = 0): string {
  const lines = source.split(/\n/);
  const start = Math.max(0, line - 1 - radius);
  const end = Math.min(lines.length, line + radius);
  return lines
    .slice(start, end)
    .map((text) => text.trimEnd())
    .join("\n")
    .slice(0, 240);
}

export function findOffset(source: string, needle: string, from = 0): number {
  const index = source.indexOf(needle, from);
  return index;
}
