import bundledSnapshot from "../data/caniemail.json" with { type: "json" };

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
let snapshotReader: (() => CaniemailSnapshot) | undefined;

export function setCaniemailReader(reader: () => CaniemailSnapshot): void {
  snapshotReader = reader;
  cached = undefined;
}

export function caniemailSnapshotPath(): string {
  throw new Error("Snapshot paths are resolved by the Node compatibility loader.");
}

export function clearCaniemailCache(): void {
  cached = undefined;
}

export function loadCaniemail(): CaniemailSnapshot {
  if (cached) {
    return cached;
  }
  cached = snapshotReader ? snapshotReader() : (bundledSnapshot as unknown as CaniemailSnapshot);
  return cached;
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
