export interface DisableState {
  file: Set<string>;
  nextLine: Map<number, Set<string>>;
  ranges: Array<{ id: string; start: number; end: number }>;
}

const DISABLE_FILE = /mail-gauge-disable-file\s+([a-z0-9-]+|\*)/gi;
const DISABLE_NEXT = /mail-gauge-disable-next-line\s+([a-z0-9-]+|\*)/gi;
const DISABLE = /mail-gauge-disable\s+([a-z0-9-]+|\*)/gi;
const ENABLE = /mail-gauge-enable\s+([a-z0-9-]+|\*)/gi;

function lineOf(source: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset && i < source.length; i += 1) {
    if (source.charCodeAt(i) === 10) {
      line += 1;
    }
  }
  return line;
}

export function parseDisableComments(source: string): DisableState {
  const file = new Set<string>();
  const nextLine = new Map<number, Set<string>>();
  const ranges: DisableState["ranges"] = [];
  const open = new Map<string, number>();

  for (const match of source.matchAll(DISABLE_FILE)) {
    file.add((match[1] ?? "").toLowerCase());
  }
  for (const match of source.matchAll(DISABLE_NEXT)) {
    const line = lineOf(source, match.index ?? 0) + 1;
    const set = nextLine.get(line) ?? new Set<string>();
    set.add((match[1] ?? "").toLowerCase());
    nextLine.set(line, set);
  }

  const events: Array<{ index: number; kind: "disable" | "enable"; id: string }> = [];
  for (const match of source.matchAll(DISABLE)) {
    const raw = match[0].toLowerCase();
    if (raw.includes("disable-file") || raw.includes("disable-next-line")) {
      continue;
    }
    events.push({ index: match.index ?? 0, kind: "disable", id: (match[1] ?? "").toLowerCase() });
  }
  for (const match of source.matchAll(ENABLE)) {
    events.push({ index: match.index ?? 0, kind: "enable", id: (match[1] ?? "").toLowerCase() });
  }
  events.sort((a, b) => a.index - b.index);

  for (const event of events) {
    const line = lineOf(source, event.index);
    if (event.kind === "disable") {
      open.set(event.id, line);
      continue;
    }
    const start = open.get(event.id);
    if (start !== undefined) {
      ranges.push({ id: event.id, start, end: line });
      open.delete(event.id);
    }
  }
  for (const [id, start] of open) {
    ranges.push({ id, start, end: Number.POSITIVE_INFINITY });
  }

  return { file, nextLine, ranges };
}

export function isRuleDisabled(state: DisableState, ruleId: string, line: number): boolean {
  const id = ruleId.toLowerCase();
  if (state.file.has("*") || state.file.has(id)) {
    return true;
  }
  const next = state.nextLine.get(line);
  if (next && (next.has("*") || next.has(id))) {
    return true;
  }
  return state.ranges.some((range) => (range.id === "*" || range.id === id) && line >= range.start && line <= range.end);
}
