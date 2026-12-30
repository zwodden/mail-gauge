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

export function parseDisableComments(comments: Array<{ data: string; line: number; column: number }>): DisableState {
  const file = new Set<string>();
  const nextLine = new Map<number, Set<string>>();
  const ranges: DisableState["ranges"] = [];
  const open = new Map<string, number>();
  const events: Array<{ line: number; column: number; kind: "disable" | "enable"; id: string }> = [];

  for (const comment of comments) {
    for (const match of comment.data.matchAll(DISABLE_FILE)) {
      file.add((match[1] ?? "").toLowerCase());
    }
    for (const match of comment.data.matchAll(DISABLE_NEXT)) {
      const line = comment.line + lineOf(comment.data, match.index ?? 0);
      const set = nextLine.get(line) ?? new Set<string>();
      set.add((match[1] ?? "").toLowerCase());
      nextLine.set(line, set);
    }
    for (const [pattern, kind] of [[DISABLE, "disable"], [ENABLE, "enable"]] as const) {
      for (const match of comment.data.matchAll(pattern)) {
        events.push({
          line: comment.line + lineOf(comment.data, match.index ?? 0) - 1,
          column: comment.column + (match.index ?? 0),
          kind,
          id: (match[1] ?? "").toLowerCase(),
        });
      }
    }
  }
  events.sort((a, b) => a.line - b.line || a.column - b.column);
  for (const event of events) {
    if (event.kind === "disable") {
      open.set(event.id, event.line);
      continue;
    }
    const start = open.get(event.id);
    if (start !== undefined) {
      ranges.push({ id: event.id, start, end: event.line });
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
