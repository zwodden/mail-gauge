import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const output = join(root, "site-dist");
// Static-host deployment bundle. GitHub Pages also preserves the legacy root checker.
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
cpSync(join(root, "site"), output, { recursive: true });
cpSync(join(root, "playground"), join(output, "check"), { recursive: true });
const checker = join(output, "check", "index.html");
const html = readFileSync(checker, "utf8");
writeFileSync(checker, html.replace('<a href="https://github.com/zwodden/mail-gauge">GitHub</a>', '<a href="../">Home</a>\n        <a href="https://github.com/zwodden/mail-gauge">GitHub</a>'));
console.log("Static PreMailCheck site built in site-dist/ (checker at check/).");
