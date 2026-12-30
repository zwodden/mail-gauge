import { cpSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(join(root, "dist", "data"), { recursive: true });
cpSync(join(root, "src", "data", "caniemail.json"), join(root, "dist", "data", "caniemail.json"));
cpSync(join(root, "src", "data", "regulations.json"), join(root, "dist", "data", "regulations.json"));
cpSync(join(root, "src", "data", "packs.json"), join(root, "dist", "data", "packs.json"));
