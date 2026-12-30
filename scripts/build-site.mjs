import { cpSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const output = join(root, "site-dist");
// One static website with the checker at the deployment root.
rmSync(output, { recursive: true, force: true });
cpSync(join(root, "playground"), output, { recursive: true });
console.log("Static PreMailCheck site built in site-dist/.");
