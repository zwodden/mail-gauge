const MAX_LIST_ENTRIES = 20_000;

function parseIds(raw: string) {
  if (raw.length > 500_000) throw new Error("Each list is limited to 20,000 entries and 500,000 characters.");
  const rows = raw.split(/\r?\n/).map((value) => value.trim()).filter(Boolean);
  if (rows.length > MAX_LIST_ENTRIES) throw new Error("Each list is limited to 20,000 entries and 500,000 characters.");
  const unique = new Set(rows);
  return { unique, rows: rows.length, duplicates: rows.length - unique.size };
}

/** Compare exact, trimmed opaque identifiers. No IDs are returned. */
export function compareAudienceLists(target: string, excluded: string, secondary: string) {
  const a = parseIds(target);
  const e = parseIds(excluded);
  const b = parseIds(secondary);
  let excludedFromTarget = 0;
  let overlappingSecondary = 0;
  let eligibleOverlap = 0;
  for (const id of a.unique) {
    const blocked = e.unique.has(id);
    const overlaps = b.unique.has(id);
    if (blocked) excludedFromTarget++;
    if (overlaps) overlappingSecondary++;
    if (overlaps && !blocked) eligibleOverlap++;
  }
  return {
    targetRows: a.rows, uniqueTarget: a.unique.size, duplicateTarget: a.duplicates,
    excludedRows: e.rows, uniqueExcluded: e.unique.size, duplicateExcluded: e.duplicates,
    secondaryRows: b.rows, uniqueSecondary: b.unique.size, duplicateSecondary: b.duplicates,
    excludedFromTarget, remainingTarget: a.unique.size - excludedFromTarget,
    overlappingSecondary, eligibleOverlap,
  };
}
