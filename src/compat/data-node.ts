import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { setCaniemailReader, type CaniemailSnapshot } from "./data.js";

export function caniemailSnapshotPath(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    process.env.MAIL_GAUGE_CANIEMAIL,
    join(process.cwd(), "src", "data", "caniemail.json"),
    join(here, "..", "data", "caniemail.json"),
    join(here, "data", "caniemail.json"),
    join(here, "..", "..", "src", "data", "caniemail.json"),
    join(process.cwd(), "dist", "data", "caniemail.json"),
  ].filter((path): path is string => Boolean(path));
  for (const path of candidates) {
    try {
      readFileSync(path);
      return path;
    } catch {
      // try next candidate
    }
  }
  throw new Error("Unable to load bundled Can I email compatibility data.");
}

export function useFileSnapshot(): void {
  setCaniemailReader(() => JSON.parse(readFileSync(caniemailSnapshotPath(), "utf8")) as CaniemailSnapshot);
}
