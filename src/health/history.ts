import { checkHtml } from "../engine.js";

export interface HealthSnapshot {
  checkedAt: string;
  files: number;
  findings: number;
  modules: Record<string, number>;
}

export interface HealthReport {
  current: HealthSnapshot;
  previous?: HealthSnapshot;
  delta?: number;
  topModules: Array<{ name: string; findings: number }>;
}

function moduleName(html: string, line: number): string {
  const lines = html.split(/\n/);
  for (let index = Math.min(line, lines.length) - 1; index >= 0; index -= 1) {
    const match = lines[index]?.match(/\b(?:id|class)\s*=\s*["']([^"']*(?:mktoModule|module)[^"']*)["']/i);
    if (match?.[1]) return match[1];
  }
  return "unassigned";
}

export async function measureHealth(
  files: Array<{ file: string; html: string }>,
  previous?: HealthSnapshot,
  checkedAt = new Date().toISOString(),
): Promise<HealthReport> {
  const modules: Record<string, number> = {};
  let findings = 0;
  for (const file of files) {
    const result = await checkHtml(file.html, { file: file.file, scenarios: false });
    findings += result.findings.length;
    for (const finding of result.findings) {
      const name = moduleName(file.html, finding.line);
      modules[name] = (modules[name] ?? 0) + 1;
    }
  }
  const current = { checkedAt, files: files.length, findings, modules };
  const topModules = Object.entries(modules)
    .map(([name, count]) => ({ name, findings: count }))
    .sort((a, b) => b.findings - a.findings)
    .slice(0, 8);
  return {
    current,
    previous,
    delta: previous ? current.findings - previous.findings : undefined,
    topModules,
  };
}

export function formatHealth(report: HealthReport): string {
  const lines = [
    `Template health: ${report.current.findings} finding(s) across ${report.current.files} file(s).`,
  ];
  if (report.delta !== undefined) {
    lines.push(`Change since previous run: ${report.delta > 0 ? "+" : ""}${report.delta}.`);
  }
  lines.push("Modules with the most findings:");
  lines.push(...report.topModules.map((module) => `- ${module.name}: ${module.findings}`));
  return `${lines.join("\n")}\n`;
}
