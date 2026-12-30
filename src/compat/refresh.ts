import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { CaniemailFeature, CaniemailSnapshot } from "./data.js";

const SOURCE = "https://www.caniemail.com/api/data.json";

interface RawFeature {
  slug: string;
  title: string;
  category: string;
  url: string;
  keywords?: string;
  stats: Record<string, Record<string, Array<{ version: string; support: string; note_number?: string | null }> | { version: string; support: string; note: string | null }>>;
  notes?: string | null;
  notes_by_num?: Record<string, string> | null;
}

function latestStat(value: RawFeature["stats"][string][string]): { version: string; support: string; note: string | null } {
  if (Array.isArray(value)) {
    const last = value[value.length - 1];
    return { version: last?.version ?? "", support: last?.support ?? "u", note: last?.note_number ?? null };
  }
  return value;
}

export function reduceCaniemail(raw: {
  api_version?: string;
  last_update_date?: string;
  data?: RawFeature[];
  features?: RawFeature[];
}): CaniemailSnapshot {
  const features = (raw.features ?? raw.data ?? []).map((feature) => {
    const stats: CaniemailFeature["stats"] = {};
    for (const [family, platforms] of Object.entries(feature.stats ?? {})) {
      stats[family] = {};
      for (const [platform, value] of Object.entries(platforms)) {
        stats[family]![platform] = latestStat(value);
      }
    }
    return {
      slug: feature.slug,
      title: feature.title,
      category: feature.category,
      url: feature.url,
      keywords: feature.keywords ?? "",
      stats,
      notes: feature.notes ?? null,
      notes_by_num: feature.notes_by_num ?? null,
    };
  });
  return {
    source: SOURCE,
    api_version: raw.api_version ?? "1",
    last_update_date: raw.last_update_date ?? new Date().toISOString(),
    license: "MIT",
    copyright: "Copyright (c) 2019 Rémi Parmentier",
    features,
  };
}

function snapshotPath(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(here, "..", "..", "src", "data", "caniemail.json"),
    join(process.cwd(), "src", "data", "caniemail.json"),
    join(here, "..", "data", "caniemail.json"),
  ];
  return candidates.find((path) => {
    try {
      readFileSync(path);
      return true;
    } catch {
      return false;
    }
  }) ?? candidates[1]!;
}

export async function refreshCaniemail(fetcher: typeof fetch = fetch): Promise<{ changed: boolean; lastUpdateDate: string }> {
  const response = await fetcher(SOURCE);
  if (!response.ok) {
    throw new Error(`Unable to download Can I email data (${response.status}).`);
  }
  const reduced = reduceCaniemail((await response.json()) as Parameters<typeof reduceCaniemail>[0]);
  const path = snapshotPath();
  const previous = readFileSync(path, "utf8");
  const next = `${JSON.stringify(reduced)}\n`;
  const changed = previous.trim() !== next.trim();
  if (changed) {
    writeFileSync(path, next);
  }
  return { changed, lastUpdateDate: reduced.last_update_date };
}
