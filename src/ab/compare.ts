export interface AbComparison {
  differences: string[];
  undeclared: string[];
}

function lines(html: string): string[] {
  return html.replace(/\r\n/g, "\n").split("\n");
}

export function compareVariants(left: string, right: string, declared: string[]): AbComparison {
  const a = lines(left);
  const b = lines(right);
  const differences: string[] = [];
  const max = Math.max(a.length, b.length);
  for (let i = 0; i < max; i += 1) {
    if (a[i] === b[i]) continue;
    differences.push(`line ${i + 1}: "${a[i] ?? ""}" vs "${b[i] ?? ""}"`);
  }
  const undeclared = differences.filter((difference) => !declared.some((variable) => difference.toLowerCase().includes(variable.toLowerCase())));
  return { differences, undeclared };
}

export function formatAb(report: AbComparison): string {
  const lines = [`A/B differences: ${report.differences.length}`];
  lines.push(...report.differences.map((item) => `- ${item}`));
  if (report.undeclared.length > 0) {
    lines.push(`Warning: ${report.undeclared.length} change(s) are outside the declared variables.`);
  }
  return `${lines.join("\n")}\n`;
}
