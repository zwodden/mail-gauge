import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { FileConfig } from "./config-resolve.js";

export type { FileConfig };

const CONFIG_NAMES = [
  "mail-gauge.config.json",
  "mail-gauge.config.js",
  "mail-gauge.config.mjs",
  ".mail-gaugerc.json",
  ".mail-gaugerc",
];

export function findConfigFile(start = process.cwd()): string | undefined {
  const envPath = process.env.MAIL_GAUGE_CONFIG;
  if (envPath && existsSync(envPath)) {
    return resolve(envPath);
  }
  let current = resolve(start);
  for (let i = 0; i < 12; i += 1) {
    for (const name of CONFIG_NAMES) {
      const path = resolve(current, name);
      if (existsSync(path)) {
        return path;
      }
    }
    const parent = resolve(current, "..");
    if (parent === current) {
      break;
    }
    current = parent;
  }
  return undefined;
}

export async function loadConfigFile(path: string): Promise<FileConfig> {
  if (path.endsWith(".js") || path.endsWith(".mjs")) {
    const imported = (await import(pathToFileURL(path).href)) as { default?: FileConfig } & FileConfig;
    return imported.default ?? imported;
  }
  return JSON.parse(readFileSync(path, "utf8")) as FileConfig;
}

export { resolveConfig, ruleSeverity } from "./config-resolve.js";
