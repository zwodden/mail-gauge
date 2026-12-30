import { renderTemplateVariant } from "./execute.js";
import type { BranchCoverage } from "../types.js";

interface Branch {
  id: string;
  label: string;
  path: string[];
  engine: BranchCoverage["engine"];
  assign: Record<string, unknown>;
}

function setPath(target: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.replace(/^\$/, "").split(".").filter(Boolean);
  let current = target;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i]!;
    const next = current[part];
    if (!next || typeof next !== "object") {
      current[part] = {};
    }
    current = current[part] as Record<string, unknown>;
  }
  const last = parts[parts.length - 1];
  if (last) current[last] = value;
}

function detectEngine(source: string): BranchCoverage["engine"] | undefined {
  if (/\{%-?\s*(if|unless|for)\b/.test(source)) return "liquid";
  if (/\{\{\s*#(if|unless|each)\b/.test(source)) return "handlebars";
  if (/#(?:if|foreach)\s*\(/.test(source)) return "velocity";
  return undefined;
}

function liquidBranches(source: string): Branch[] {
  const branches: Branch[] = [];
  const pattern = /\{%-?\s*(if|elsif|unless|else|endif|endunless|for|endfor)\b([^%]*?)-?%\}/gi;
  const stack: Array<{ kind: string; path: string; index: number }> = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source))) {
    const kind = match[1]!.toLowerCase();
    const expr = (match[2] ?? "").trim();
    if (kind === "if" || kind === "unless") {
      const path = expr.split(/\s+/)[0] ?? "flag";
      stack.push({ kind, path, index: branches.length });
      branches.push({
        id: `${kind}-${branches.length + 1}-then`,
        label: `${kind} ${path}`,
        path: stack.map((item) => item.path),
        engine: "liquid",
        assign: { [path]: kind === "unless" ? false : true },
      });
    } else if (kind === "elsif") {
      const path = expr.split(/\s+/)[0] ?? "flag";
      branches.push({
        id: `elsif-${branches.length + 1}`,
        label: `elsif ${path}`,
        path: [...stack.slice(0, -1).map((item) => item.path), path],
        engine: "liquid",
        assign: { [path]: true },
      });
    } else if (kind === "else") {
      const parent = stack[stack.length - 1];
      if (parent) {
        branches.push({
          id: `else-${branches.length + 1}`,
          label: `else of ${parent.path}`,
          path: stack.map((item) => item.path),
          engine: "liquid",
          assign: { [parent.path]: parent.kind === "unless" ? true : false },
        });
      }
    } else if (kind === "for") {
      const parsed = expr.match(/^([A-Za-z_][\w]*)\s+in\s+([A-Za-z_][\w.]*)$/);
      const collection = parsed?.[2] ?? "items";
      stack.push({ kind, path: collection, index: branches.length });
      branches.push({
        id: `for-${branches.length + 1}`,
        label: `for ${collection}`,
        path: stack.map((item) => item.path),
        engine: "liquid",
        assign: { [collection]: [{ name: "sample" }] },
      });
      branches.push({
        id: `for-empty-${branches.length + 1}`,
        label: `empty ${collection}`,
        path: stack.map((item) => item.path),
        engine: "liquid",
        assign: { [collection]: [] },
      });
    } else if (kind === "endif" || kind === "endunless" || kind === "endfor") {
      stack.pop();
    }
  }
  return branches;
}

function handlebarsBranches(source: string): Branch[] {
  const branches: Branch[] = [];
  const pattern = /\{\{\s*(#if|#unless|#each|else|\/if|\/unless|\/each)\b([^}]*)\}\}/gi;
  const stack: Array<{ kind: string; path: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source))) {
    const kind = match[1]!.toLowerCase();
    const expr = (match[2] ?? "").trim();
    if (kind === "#if" || kind === "#unless") {
      const path = expr.split(/\s+/)[0] ?? "flag";
      stack.push({ kind, path });
      branches.push({
        id: `${kind}-${branches.length + 1}`,
        label: `${kind} ${path}`,
        path: stack.map((item) => item.path),
        engine: "handlebars",
        assign: { [path]: kind === "#unless" ? false : true },
      });
    } else if (kind === "else") {
      const parent = stack[stack.length - 1];
      if (parent?.kind === "#each") {
        branches.push({
          id: `each-else-${branches.length + 1}`,
          label: `empty ${parent.path}`,
          path: stack.map((item) => item.path),
          engine: "handlebars",
          assign: { [parent.path]: [] },
        });
      } else if (parent) {
        branches.push({
          id: `else-${branches.length + 1}`,
          label: `else of ${parent.path}`,
          path: stack.map((item) => item.path),
          engine: "handlebars",
          assign: { [parent.path]: parent.kind === "#unless" ? true : false },
        });
      }
    } else if (kind === "#each") {
      const path = expr.split(/\s+/)[0] ?? "items";
      stack.push({ kind, path });
      branches.push({
        id: `each-${branches.length + 1}`,
        label: `each ${path}`,
        path: stack.map((item) => item.path),
        engine: "handlebars",
        assign: { [path]: [{ name: "sample" }] },
      });
    } else {
      stack.pop();
    }
  }
  return branches;
}

function velocityBranches(source: string): Branch[] {
  const branches: Branch[] = [];
  const pattern = /#(elseif|foreach|if|else|end)(?!if)(?:\s*\(([^)]*)\))?/gi
  const stack: Array<{ kind: string; path: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source))) {
    const kind = match[1]!.toLowerCase();
    const expr = (match[2] ?? "").trim();
    if (kind === "if") {
      const path = (expr.match(/\$!?\{?([A-Za-z_][\w.]*)/) ?? [])[1] ?? "flag";
      stack.push({ kind, path });
      branches.push({
        id: `if-${branches.length + 1}`,
        label: `if ${path}`,
        path: stack.map((item) => item.path),
        engine: "velocity",
        assign: { [path]: true },
      });
    } else if (kind === "elseif") {
      const path = (expr.match(/\$!?\{?([A-Za-z_][\w.]*)/) ?? [])[1] ?? "flag";
      branches.push({
        id: `elseif-${branches.length + 1}`,
        label: `elseif ${path}`,
        path: [...stack.slice(0, -1).map((item) => item.path), path],
        engine: "velocity",
        assign: { [path]: true },
      });
    } else if (kind === "else") {
      const parent = stack[stack.length - 1];
      if (parent) {
        branches.push({
          id: `else-${branches.length + 1}`,
          label: `else of ${parent.path}`,
          path: stack.map((item) => item.path),
          engine: "velocity",
          assign: { [parent.path]: false },
        });
      }
    } else if (kind === "foreach") {
      const parsed = expr.match(/\$!?\{?([A-Za-z_][\w]*)\}?\s+in\s+\$!?\{?([A-Za-z_][\w.]*)/);
      const collection = parsed?.[2] ?? "items";
      stack.push({ kind, path: collection });
      branches.push({
        id: `foreach-${branches.length + 1}`,
        label: `foreach ${collection}`,
        path: stack.map((item) => item.path),
        engine: "velocity",
        assign: { [collection]: ["sample"] },
      });
    } else {
      stack.pop();
    }
  }
  return branches;
}

function scenarioFor(branch: Branch, all: Branch[]): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const item of all) {
    for (const [key, value] of Object.entries(item.assign)) {
      if (!(key in data)) setPath(data, key, Array.isArray(value) ? [] : false);
    }
  }
  for (const parent of branch.path.slice(0, -1)) {
    const owner = all.find((item) => item.assign[parent] !== undefined && item.assign[parent] !== false && !Array.isArray(item.assign[parent]));
    if (owner) setPath(data, parent, owner.assign[parent]);
    else setPath(data, parent, true);
  }
  for (const [key, value] of Object.entries(branch.assign)) {
    setPath(data, key, value);
  }
  return data;
}

export function extractBranches(source: string): { engine: BranchCoverage["engine"]; branches: Branch[] } | undefined {
  const engine = detectEngine(source);
  if (!engine) return undefined;
  const branches = engine === "liquid" ? liquidBranches(source) : engine === "handlebars" ? handlebarsBranches(source) : velocityBranches(source);
  return { engine, branches };
}

export async function coverBranches(source: string): Promise<BranchCoverage> {
  const extracted = extractBranches(source);
  if (!extracted || extracted.branches.length === 0) {
    return { engine: extracted?.engine ?? "liquid", scenarios: [], branches: [] };
  }
  const scenarios = extracted.branches.map((branch, index) => ({
    name: `branch-${index + 1}`,
    data: scenarioFor(branch, extracted.branches),
  }));
  const rendered: Array<string | undefined> = [];
  for (const scenario of scenarios) {
    try {
      rendered.push(await renderTemplateVariant(source, extracted.engine, scenario.data));
    } catch {
      rendered.push(undefined);
    }
  }
  const branches = extracted.branches.map((branch, index) => {
    const html = rendered[index];
    return { id: branch.id, label: branch.label, covered: html !== undefined, scenario: scenarios[index]?.name };
  });
  return { engine: extracted.engine, scenarios, branches };
}

export function formatBranchCoverage(report: BranchCoverage): string {
  const covered = report.branches.filter((branch) => branch.covered).length;
  const lines = [
    `Branch coverage (${report.engine}): ${covered}/${report.branches.length} covered`,
    ...report.branches.map((branch) => `  ${branch.covered ? "covered" : "uncovered"}  ${branch.label}${branch.scenario ? ` via ${branch.scenario}` : ""}`),
  ];
  return `${lines.join("\n")}\n`;
}
