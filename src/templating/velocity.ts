export const VELOCITY_SUBSET_LIMITS = [
  "Supports #if/#elseif/#else/#end, #foreach/#end, #set, and references $name, ${name}, $!name, and $!{name}.",
  "Does not support #macro, #parse, #include, #evaluate, method calls, or Java/.class access.",
  "Undefined quiet references render as empty. Other undefined references stay literal.",
];

type Scope = Record<string, unknown>;

function lookup(scope: Scope, path: string): unknown {
  const parts = path.replace(/^\$!?\{?/, "").replace(/\}$/, "").split(".");
  let current: unknown = scope;
  for (const part of parts) {
    if (!part) continue;
    if (!current || typeof current !== "object" || !(part in (current as Scope))) {
      return undefined;
    }
    current = (current as Scope)[part];
  }
  return current;
}

function truthy(value: unknown): boolean {
  return !(value === undefined || value === null || value === false || value === "");
}

function renderRefs(input: string, scope: Scope): string {
  return input.replace(/\$!?\{?[A-Za-z][\w.]*\}?/g, (raw) => {
    const quiet = raw.startsWith("$!");
    const value = lookup(scope, raw);
    if (value === undefined || value === null) {
      return quiet ? "" : raw;
    }
    return String(value);
  });
}

function findBlock(source: string, start: number): { body: string; end: number } {
  let depth = 1;
  const pattern = /#(?:if|foreach)\b|#end\b/g;
  pattern.lastIndex = start;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source))) {
    if (match[0] === "#end") {
      depth -= 1;
      if (depth === 0) {
        return { body: source.slice(start, match.index), end: match.index + match[0].length };
      }
    } else {
      depth += 1;
    }
  }
  throw new Error("Velocity subset block is missing #end.");
}

export function renderVelocitySubset(source: string, data: Scope): string {
  if (/#(?:macro|parse|include|evaluate)\b|\.getClass\s*\(|\$[A-Za-z][\w.]*\s*\(/.test(source)) {
    throw new Error("Velocity template uses a directive outside the documented subset.");
  }
  const scope: Scope = { ...data };
  let output = "";
  let i = 0;
  while (i < source.length) {
    if (source.startsWith("##", i)) {
      const newline = source.indexOf("\n", i);
      i = newline === -1 ? source.length : newline;
      continue;
    }
    if (source.startsWith("#set", i)) {
      const match = source.slice(i).match(/^#set\s*\(\s*\$([A-Za-z][\w.]*)\s*=\s*("([^"]*)"|'([^']*)'|\$!?\{?[A-Za-z][\w.]*\}?)\s*\)/);
      if (!match) {
        throw new Error("Velocity #set is outside the documented subset.");
      }
      const value = match[3] ?? match[4] ?? lookup(scope, match[2] ?? "");
      scope[match[1] ?? ""] = value;
      i += match[0].length;
      continue;
    }
    if (source.startsWith("#if", i)) {
      const match = source.slice(i).match(/^#if\s*\(\s*\$!?\{?([A-Za-z][\w.]*)\}?\s*\)/);
      if (!match) {
        throw new Error("Velocity #if is outside the documented subset.");
      }
      const block = findBlock(source, i + match[0].length);
      const branches = block.body.split(/#elseif\s*\(\s*\$!?\{?([A-Za-z][\w.]*)\}?\s*\)|#else\b/);
      let chosen = "";
      if (truthy(lookup(scope, match[1] ?? ""))) {
        chosen = branches[0] ?? "";
      } else {
        const elseIndex = block.body.search(/#else\b/);
        chosen = elseIndex >= 0 ? block.body.slice(elseIndex + 5) : "";
      }
      output += renderVelocitySubset(chosen, scope);
      i = block.end;
      continue;
    }
    if (source.startsWith("#foreach", i)) {
      const match = source.slice(i).match(/^#foreach\s*\(\s*\$([A-Za-z][\w]*)\s+in\s+\$([A-Za-z][\w.]*)\s*\)/);
      if (!match) {
        throw new Error("Velocity #foreach is outside the documented subset.");
      }
      const block = findBlock(source, i + match[0].length);
      const list = lookup(scope, match[2] ?? "");
      if (Array.isArray(list)) {
        for (const item of list.slice(0, 200)) {
          output += renderVelocitySubset(block.body, { ...scope, [match[1] ?? "item"]: item });
        }
      }
      i = block.end;
      continue;
    }
    const next = source.slice(i + 1).search(/#(?:if|foreach|set|end)\b|##/);
    const end = next === -1 ? source.length : i + 1 + next;
    output += renderRefs(source.slice(i, end), scope);
    i = end;
  }
  return output;
}
