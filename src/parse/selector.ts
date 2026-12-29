export type Combinator = " " | ">" | "+" | "~";

export interface AttrSelector {
  name: string;
  operator?: "=" | "~=" | "|=" | "^=" | "$=" | "*=";
  value?: string;
}

export interface CompoundSelector {
  tag?: string;
  id?: string;
  classes: string[];
  attrs: AttrSelector[];
  universal: boolean;
}

export interface SelectorPart {
  combinator?: Combinator;
  compound: CompoundSelector;
}

function parseCompound(raw: string): CompoundSelector | undefined {
  const compound: CompoundSelector = { classes: [], attrs: [], universal: false };
  let i = 0;
  const source = raw.trim();
  if (!source) {
    return undefined;
  }
  if (source[0] === "*") {
    compound.universal = true;
    i = 1;
  } else if (/^[a-zA-Z][\w:-]*/.test(source)) {
    const match = source.match(/^[a-zA-Z][\w:-]*/);
    compound.tag = match?.[0]?.toLowerCase();
    i = match?.[0].length ?? 0;
  }
  while (i < source.length) {
    const char = source[i];
    if (char === "#") {
      const match = source.slice(i + 1).match(/^[\w-]+/);
      if (!match) return undefined;
      compound.id = match[0];
      i += 1 + match[0].length;
      continue;
    }
    if (char === ".") {
      const match = source.slice(i + 1).match(/^[\w-]+/);
      if (!match) return undefined;
      compound.classes.push(match[0]);
      i += 1 + match[0].length;
      continue;
    }
    if (char === "[") {
      const end = source.indexOf("]", i);
      if (end === -1) return undefined;
      const body = source.slice(i + 1, end).trim();
      const attrMatch = body.match(/^([\w:-]+)\s*(?:([~|^$*]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\s"'\]]+)))?$/);
      if (!attrMatch) return undefined;
      compound.attrs.push({
        name: (attrMatch[1] ?? "").toLowerCase(),
        operator: attrMatch[2] as AttrSelector["operator"] | undefined,
        value: attrMatch[3] ?? attrMatch[4] ?? attrMatch[5],
      });
      i = end + 1;
      continue;
    }
    if (char === ":") {
      return undefined;
    }
    return undefined;
  }
  return compound;
}

export function parseSelector(selector: string): SelectorPart[] | undefined {
  const trimmed = selector.trim();
  if (!trimmed || trimmed.includes("(")) {
    return undefined;
  }
  const parts: SelectorPart[] = [];
  let i = 0;
  let pending: Combinator | undefined;
  while (i < trimmed.length) {
    while (trimmed[i] === " ") {
      if (parts.length > 0 && pending === undefined) {
        pending = " ";
      }
      i += 1;
    }
    if (i >= trimmed.length) break;
    if (trimmed[i] === ">" || trimmed[i] === "+" || trimmed[i] === "~") {
      pending = trimmed[i] as Combinator;
      i += 1;
      continue;
    }
    let end = i;
    while (end < trimmed.length && !" >+~".includes(trimmed[end] ?? "")) {
      if (trimmed[end] === "[") {
        const close = trimmed.indexOf("]", end);
        if (close === -1) return undefined;
        end = close + 1;
        continue;
      }
      end += 1;
    }
    const compound = parseCompound(trimmed.slice(i, end));
    if (!compound) {
      return undefined;
    }
    parts.push({ combinator: parts.length === 0 ? undefined : pending ?? " ", compound });
    pending = undefined;
    i = end;
  }
  return parts.length > 0 ? parts : undefined;
}

export function selectorSpecificity(parts: SelectorPart[]): [number, number, number] {
  let ids = 0;
  let classes = 0;
  let tags = 0;
  for (const part of parts) {
    if (part.compound.id) ids += 1;
    classes += part.compound.classes.length + part.compound.attrs.length;
    if (part.compound.tag) tags += 1;
  }
  return [ids, classes, tags];
}
