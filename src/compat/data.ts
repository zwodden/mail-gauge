import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export interface CaniemailFeature {
  slug: string;
  title: string;
  category: string;
  url: string;
  keywords: string;
  stats: Record<string, Record<string, { version: string; support: string; note: string | null }>>;
  notes: string | null;
  notes_by_num: Record<string, string> | null;
}

export interface CaniemailSnapshot {
  source: string;
  api_version: string;
  last_update_date: string;
  license: string;
  copyright: string;
  features: CaniemailFeature[];
}

let cached: CaniemailSnapshot | undefined;

function candidatePaths(): string[] {
  const here = dirname(fileURLToPath(import.meta.url));
  return [
    join(here, "..", "data", "caniemail.json"),
    join(here, "data", "caniemail.json"),
    join(here, "..", "..", "src", "data", "caniemail.json"),
    join(process.cwd(), "src", "data", "caniemail.json"),
  ];
}

export function loadCaniemail(): CaniemailSnapshot {
  if (cached) {
    return cached;
  }
  for (const path of candidatePaths()) {
    try {
      cached = JSON.parse(readFileSync(path, "utf8")) as CaniemailSnapshot;
      return cached;
    } catch {
      // try next candidate
    }
  }
  throw new Error("Unable to load bundled Can I email compatibility data.");
}

export function featureBySlug(slug: string): CaniemailFeature | undefined {
  return loadCaniemail().features.find((feature) => feature.slug === slug);
}

export function supportFor(slug: string, client: string): "y" | "n" | "a" | "u" {
  const feature = featureBySlug(slug);
  if (!feature) {
    return "u";
  }
  const [family, platform] = client.split(".");
  if (!family || !platform) {
    return "u";
  }
  const support = feature.stats[family]?.[platform]?.support;
  if (support === "y" || support === "n" || support === "a") {
    return support;
  }
  return "u";
}
