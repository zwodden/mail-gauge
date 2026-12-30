export interface CssDeclaration {
  property: string;
  value: string;
  important: boolean;
}

export interface CssRule {
  selectors: string[];
  declarations: CssDeclaration[];
  media?: string;
  source: "style" | "inline";
  raw: string;
}

export interface CssScan {
  rules: CssRule[];
  atRules: Array<{ name: string; prelude: string }>;
  unbalanced: boolean;
  rawBlocks: string[];
}

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "));
}

export function parseDeclarations(style: string): CssDeclaration[] {
  const declarations: CssDeclaration[] = [];
  for (const part of style.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) {
      continue;
    }
    const colon = trimmed.indexOf(":");
    if (colon <= 0) {
      continue;
    }
    const property = trimmed.slice(0, colon).trim().toLowerCase();
    let value = trimmed.slice(colon + 1).trim();
    const important = /!important$/i.test(value);
    if (important) {
      value = value.replace(/!important$/i, "").trim();
    }
    if (property) {
      declarations.push({ property, value, important });
    }
  }
  return declarations;
}

function splitSelectors(list: string): string[] {
  const selectors: string[] = [];
  let start = 0;
  let depth = 0;
  let quote = "";
  for (let i = 0; i < list.length; i += 1) {
    const char = list[i] ?? "";
    if (char === "\\") {
      i += 1;
      continue;
    }
    if (quote) {
      if (char === quote) quote = "";
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
    } else if (char === "(" || char === "[") {
      depth += 1;
    } else if (char === ")" || char === "]") {
      depth = Math.max(0, depth - 1);
    } else if (char === "," && depth === 0) {
      selectors.push(list.slice(start, i).trim());
      start = i + 1;
    }
  }
  selectors.push(list.slice(start).trim());
  return selectors.filter(Boolean);
}

export function parseStylesheet(css: string, source: "style" | "inline" = "style"): CssScan {
  const cleaned = stripComments(css);
  const rules: CssRule[] = [];
  const atRules: Array<{ name: string; prelude: string }> = [];
  let unbalanced = false;

  const open = (cleaned.match(/\{/g) ?? []).length;
  const close = (cleaned.match(/\}/g) ?? []).length;
  if (open !== close) {
    unbalanced = true;
  }

  let i = 0;
  const mediaStack: string[] = [];

  while (i < cleaned.length) {
    while (i < cleaned.length && /\s/.test(cleaned[i] ?? "")) {
      i += 1;
    }
    if (i >= cleaned.length) {
      break;
    }
    if (cleaned[i] === "}") {
      mediaStack.pop();
      i += 1;
      continue;
    }
    if (cleaned[i] === "@") {
      const start = i;
      i += 1;
      while (i < cleaned.length && /[a-z-]/i.test(cleaned[i] ?? "")) {
        i += 1;
      }
      const name = cleaned.slice(start + 1, i).toLowerCase();
      const preludeStart = i;
      while (i < cleaned.length && cleaned[i] !== "{" && cleaned[i] !== ";") {
        i += 1;
      }
      const prelude = cleaned.slice(preludeStart, i).trim();
      atRules.push({ name, prelude });
      if (cleaned[i] === ";") {
        i += 1;
        continue;
      }
      if (cleaned[i] === "{") {
        i += 1;
        if (name === "media" || name === "supports") {
          mediaStack.push(prelude);
          continue;
        }
        let depth = 1;
        while (i < cleaned.length && depth > 0) {
          if (cleaned[i] === "{") depth += 1;
          if (cleaned[i] === "}") depth -= 1;
          i += 1;
        }
        continue;
      }
      continue;
    }

    const selectorStart = i;
    while (i < cleaned.length && cleaned[i] !== "{") {
      i += 1;
    }
    if (i >= cleaned.length) {
      unbalanced = true;
      break;
    }
    const selectors = splitSelectors(cleaned.slice(selectorStart, i));
    i += 1;
    const bodyStart = i;
    let depth = 1;
    while (i < cleaned.length && depth > 0) {
      if (cleaned[i] === "{") depth += 1;
      if (cleaned[i] === "}") depth -= 1;
      if (depth > 0) i += 1;
    }
    const body = cleaned.slice(bodyStart, i);
    if (cleaned[i] === "}") {
      i += 1;
    }
    rules.push({
      selectors,
      declarations: parseDeclarations(body),
      media: mediaStack[mediaStack.length - 1],
      source,
      raw: body,
    });
  }

  return { rules, atRules, unbalanced, rawBlocks: [css] };
}

export function declarationsToMap(declarations: CssDeclaration[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const declaration of declarations) {
    map.set(declaration.property, declaration.value);
  }
  return map;
}

export function expandBackground(value: string): { color?: string; image?: string } {
  const result: { color?: string; image?: string } = {};
  if (/url\(/i.test(value)) {
    result.image = value;
  }
  const hex = value.match(/#(?:[0-9a-f]{3,8})\b/i);
  if (hex) {
    result.color = hex[0];
  }
  const rgb = value.match(/rgba?\([^)]+\)/i);
  if (rgb) {
    result.color = rgb[0];
  }
  const named = value.match(
    /\b(black|white|red|green|blue|gray|grey|silver|maroon|navy|teal|olive|purple|aqua|fuchsia|yellow|orange|transparent)\b/i,
  );
  if (!result.color && named) {
    result.color = named[0];
  }
  return result;
}
