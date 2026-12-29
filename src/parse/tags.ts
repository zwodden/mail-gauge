import { locationAt } from "../locations.js";

const VOID = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

const STRUCTURAL = new Set([
  "html",
  "head",
  "body",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "td",
  "th",
  "div",
  "span",
  "a",
  "style",
  "title",
  "ul",
  "ol",
  "li",
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
]);

const OPTIONAL_END = new Set(["p", "li", "dt", "dd", "option", "tr", "td", "th", "thead", "tbody", "tfoot"]);

const IMPLIED_CLOSE: Record<string, Set<string>> = {
  p: new Set(["p", "div", "table", "ul", "ol", "h1", "h2", "h3", "h4", "h5", "h6"]),
  li: new Set(["li"]),
  td: new Set(["td", "th", "tr"]),
  th: new Set(["td", "th", "tr"]),
  tr: new Set(["tr", "thead", "tbody", "tfoot"]),
};

export interface TagIssue {
  message: string;
  line: number;
  column: number;
}

export function findUnbalancedTags(source: string): TagIssue[] {
  const issues: TagIssue[] = [];
  const stack: Array<{ name: string; offset: number }> = [];
  const length = source.length;
  let i = 0;

  const skipComment = (): boolean => {
    if (source.startsWith("<!--", i)) {
      const end = source.indexOf("-->", i + 4);
      i = end === -1 ? length : end + 3;
      return true;
    }
    return false;
  };

  while (i < length) {
    if (skipComment()) {
      continue;
    }
    if (source[i] !== "<") {
      i += 1;
      continue;
    }
    if (source.startsWith("<!", i) || source.startsWith("<?", i)) {
      const end = source.indexOf(">", i + 2);
      i = end === -1 ? length : end + 1;
      continue;
    }
    const close = source[i + 1] === "/";
    const nameStart = close ? i + 2 : i + 1;
    let nameEnd = nameStart;
    while (nameEnd < length && /[a-zA-Z0-9:-]/.test(source[nameEnd] ?? "")) {
      nameEnd += 1;
    }
    const name = source.slice(nameStart, nameEnd).toLowerCase();
    const tagEnd = source.indexOf(">", nameEnd);
    if (!name || tagEnd === -1) {
      i += 1;
      continue;
    }
    const raw = source.slice(i, tagEnd + 1);
    const selfClosing = /\/>$/.test(raw) || VOID.has(name);
    i = tagEnd + 1;

    if (name === "style" || name === "script") {
      if (!close) {
        const closer = new RegExp(`</${name}\\s*>`, "i");
        const rest = source.slice(i);
        const match = closer.exec(rest);
        if (!match) {
          const loc = locationAt(source, tagEnd);
          issues.push({
            message: `<${name}> is not closed.`,
            line: loc.line,
            column: loc.column,
          });
          continue;
        }
        i += match.index + match[0].length;
      }
      continue;
    }

    if (!STRUCTURAL.has(name) && !name.includes(":")) {
      continue;
    }

    if (!close && IMPLIED_CLOSE[stack[stack.length - 1]?.name ?? ""]?.has(name)) {
      stack.pop();
    }

    if (close) {
      const last = stack[stack.length - 1];
      if (!last) {
        const loc = locationAt(source, nameStart);
        issues.push({
          message: `Unexpected closing tag </${name}>.`,
          line: loc.line,
          column: loc.column,
        });
        continue;
      }
      if (last.name !== name) {
        const index = [...stack].reverse().findIndex((entry) => entry.name === name);
        const optionalOnly =
          index >= 0 &&
          stack.slice(stack.length - index - 1, stack.length - 1).every((entry) => OPTIONAL_END.has(entry.name));
        if (!optionalOnly) {
          const loc = locationAt(source, nameStart);
          issues.push({
            message: `Expected </${last.name}> but found </${name}>.`,
            line: loc.line,
            column: loc.column,
          });
        }
        if (index >= 0) {
          stack.splice(stack.length - 1 - index, index + 1);
        }
        continue;
      }
      stack.pop();
      continue;
    }

    if (!selfClosing) {
      stack.push({ name, offset: nameStart });
    }
  }

  for (const open of stack) {
    if (OPTIONAL_END.has(open.name)) {
      continue;
    }
    const loc = locationAt(source, open.offset);
    issues.push({
      message: `<${open.name}> is not closed.`,
      line: loc.line,
      column: loc.column,
    });
  }

  return issues;
}
