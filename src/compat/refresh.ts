import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { clearCaniemailCache, type CaniemailFeature, type CaniemailSnapshot } from "./data.js";
import { caniemailSnapshotPath } from "./data-node.js";

const SOURCE = "https://www.caniemail.com/api/data.json";

interface RawFeature {
  slug: string;
  title: string;
  category: string;
  url: string;
  keywords?: string;
  stats: Record<string, Record<string, Array<{ version: string; support: string; note_number?: string | null }> | Record<string, string> | { version: string; support: string; note: string | null }>>;
  notes?: string | null;
  notes_by_num?: Record<string, string> | null;
}

function compareVersions(left: string, right: string): number {
  const a = left.split(/[^0-9]+/).filter(Boolean).map(Number);
  const b = right.split(/[^0-9]+/).filter(Boolean).map(Number);
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return left.localeCompare(right);
}

function parseSupport(raw: string): { support: string; note: string | null } {
  const match = raw.trim().match(/^([a-z])(?:\s+#(\d+))?/i);
  return { support: match?.[1] ?? "u", note: match?.[2] ?? null };
}

function latestStat(value: RawFeature["stats"][string][string]): { version: string; support: string; note: string | null } {
  if (Array.isArray(value)) {
    const last = value[value.length - 1];
    return { version: last?.version ?? "", support: last?.support ?? "u", note: last?.note_number ?? null };
  }
  if (value && typeof value === "object" && "support" in value && "version" in value) {
    return value as { version: string; support: string; note: string | null };
  }
  const versions = Object.keys(value ?? {}).sort(compareVersions);
  const version = versions[versions.length - 1] ?? "";
  const raw = version ? String((value as Record<string, string>)[version] ?? "u") : "u";
  const parsed = parseSupport(raw);
  return { version, support: parsed.support, note: parsed.note };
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

export async function refreshCaniemail(fetcher: typeof fetch = fetch): Promise<{ changed: boolean; lastUpdateDate: string; path: string }> {
  const response = await fetcher(SOURCE);
  if (!response.ok) {
    throw new Error(`Unable to download Can I email data (${response.status}).`);
  }
  const reduced = reduceCaniemail((await response.json()) as Parameters<typeof reduceCaniemail>[0]);
  const path = caniemailSnapshotPath();
  const previous = readFileSync(path, "utf8");
  const next = `${JSON.stringify(reduced)}\n`;
  const changed = previous.trim() !== next.trim();
  if (changed) {
    writeFileSync(path, next);
    const distCopy = join(process.cwd(), "dist", "data", "caniemail.json");
    if (distCopy !== path) {
      try {
        readFileSync(distCopy);
        writeFileSync(distCopy, next);
      } catch {
        // installed packages only have the bundled dist snapshot
      }
    }
    clearCaniemailCache();
  }
  return { changed, lastUpdateDate: reduced.last_update_date, path };
}
