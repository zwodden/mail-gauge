import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { builtinRules, ruleCountsByCategory } from "../dist/rules/registry.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const docsDir = join(root, "docs", "rules");
mkdirSync(docsDir, { recursive: true });

const counts = ruleCountsByCategory();
const index = [
  "# PreMailCheck rules",
  "",
  `PreMailCheck ships ${builtinRules.length} rules. Each rule has a stable id, a default severity, and a suggested fix.`,
  "",
  "A pass means the enabled rules found no blocking issues. No checker catches every client, data condition, or legal requirement.",
  "",
  "## Counts by category",
  "",
  ...Object.entries(counts).map(([category, count]) => `- ${category}: ${count}`),
  "",
  "## Rule index",
  "",
  ...builtinRules.map((rule) => `- [\`${rule.meta.id}\`](./${rule.meta.id}.md) — ${rule.meta.title}`),
  "",
];
writeFileSync(join(docsDir, "README.md"), index.join("\n"));

for (const rule of builtinRules) {
  const body = [
    `# ${rule.meta.id}`,
    "",
    `**${rule.meta.title}**`,
    "",
    `- Category: ${rule.meta.category}`,
    `- Default severity: ${rule.meta.severity}`,
    "",
    rule.meta.summary,
    "",
    "## Why it matters",
    "",
    rule.meta.rationale,
    "",
    "## Suggested fix",
    "",
    rule.meta.fix,
    "",
  ];
  if (rule.meta.limitations) {
    body.push("## Limitations", "", rule.meta.limitations, "");
  }
  writeFileSync(join(docsDir, `${rule.meta.id}.md`), body.join("\n"));
}

console.log(`Wrote ${builtinRules.length} rule docs.`);
