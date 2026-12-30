import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { MAX_HTML_BYTES, MAX_INPUT_FILES, assertInputSize } from "../limits.js";
import { parseEml } from "../parse/eml.js";

export interface LoadedInput {
  file: string;
  html: string;
  text?: string;
  subject?: string;
  headers?: Record<string, string>;
  kind: "html" | "eml" | "stdin";
  rawEml?: string;
}

const HTML_EXT = new Set([".html", ".htm"]);
const EML_EXT = new Set([".eml"]);

function isGlob(path: string): boolean {
  return /[*?[]/.test(path);
}

function walkDir(dir: string, into: string[]): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist" || entry.name.startsWith(".")) {
      continue;
    }
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDir(full, into);
      continue;
    }
    const ext = extname(entry.name).toLowerCase();
    if (HTML_EXT.has(ext) || EML_EXT.has(ext)) {
      into.push(full);
    }
  }
}

function matchGlob(pattern: string): string[] {
  const resolved = resolve(pattern);
  const slash = Math.max(pattern.lastIndexOf("/"), pattern.lastIndexOf("\\"));
  const dir = slash >= 0 ? resolve(pattern.slice(0, slash) || ".") : process.cwd();
  const globPart = slash >= 0 ? pattern.slice(slash + 1) : pattern;
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    throw new Error(`File not found: ${pattern}`);
  }
  const recursive = globPart.includes("**") || pattern.includes("**/");
  const files: string[] = [];
  const visit = (current: string) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name === "dist") {
        continue;
      }
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        if (recursive) {
          visit(full);
        }
        continue;
      }
      if (globToRegExp(globPart).test(entry.name) || (recursive && globToRegExp(globPart.replace(/^\*\*\//, "")).test(entry.name))) {
        files.push(full);
      }
    }
  };
  visit(dir);
  if (files.length === 0 && !existsSync(resolved)) {
    throw new Error(`No files matched: ${pattern}`);
  }
  return files.sort();
}

function globToRegExp(glob: string): RegExp {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
  return new RegExp(`^${escaped}$`, "i");
}

export function expandInputs(paths: string[]): string[] {
  const files: string[] = [];
  for (const path of paths) {
    if (path === "-") {
      files.push("-");
      continue;
    }
    if (isGlob(path)) {
      files.push(...matchGlob(path));
      continue;
    }
    const resolved = resolve(path);
    if (!existsSync(resolved)) {
      throw new Error(`File not found: ${path}`);
    }
    const stat = statSync(resolved);
    if (stat.isDirectory()) {
      walkDir(resolved, files);
      continue;
    }
    files.push(resolved);
  }
  const unique = [...new Set(files)];
  if (unique.length > MAX_INPUT_FILES) {
    throw new Error(`Refusing to check ${unique.length} files; the limit is ${MAX_INPUT_FILES}.`);
  }
  return unique;
}

export function loadInput(path: string, stdinHtml?: string): LoadedInput {
  if (path === "-") {
    const html = stdinHtml ?? "";
    assertInputSize(html, MAX_HTML_BYTES, "stdin");
    return { file: "stdin", html, kind: "stdin" };
  }
  const raw = readFileSync(path, "utf8");
  const ext = extname(path).toLowerCase();
  if (EML_EXT.has(ext)) {
    const parsed = parseEml(raw);
    if (!parsed.html) {
      throw new Error(`${path} does not contain a text/html part.`);
    }
    assertInputSize(parsed.html, MAX_HTML_BYTES, path);
    return {
      file: path,
      html: parsed.html,
      text: parsed.text,
      subject: parsed.subject,
      headers: parsed.headers,
      kind: "eml",
      rawEml: raw,
    };
  }
  assertInputSize(raw, MAX_HTML_BYTES, path);
  return { file: path, html: raw, kind: "html" };
}
