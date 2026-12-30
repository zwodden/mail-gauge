// Create a deliberately limited summary, not a regex-based redaction of
// arbitrary source content. Only static rule catalog text and counts leave
// the detailed report. No filenames, raw evidence, URLs, token values,
// campaign metadata, provider attributes, or dynamic rule messages.
const SEVERITIES = new Set(["error", "warning", "info"]);
const CATEGORIES = new Set(["Accessibility", "Outlook", "Dark mode", "Links", "Images", "Content", "Compliance", "Security", "Deliverability"]);
const integer = (value) => Number.isSafeInteger(value) && value >= 0 ? value : 0;
const known = (catalog, id) => typeof id === "string" && catalog.has(id);
const metadata = (catalog, id) => catalog.get(id);

export function buildShareSummary(payload, catalog) {
  const rules = payload.rules.filter((rule) => known(catalog, rule.ruleId)).map((rule) => {
    const meta = metadata(catalog, rule.ruleId);
    return {
      ruleId: rule.ruleId,
      severity: SEVERITIES.has(rule.severity) ? rule.severity : "info",
      title: meta.title,
      why: meta.rationale,
      fix: meta.fix,
      occurrences: rule.occurrences.map((occurrence) => ({
        line: integer(occurrence.line),
        message: "Source evidence omitted",
      })),
    };
  });
  return {
    schema: "premailcheck-share-summary/v1",
    date: payload.date,
    version: payload.version,
    score: integer(payload.score),
    grade: ["A", "B", "C", "D", "F"].includes(payload.grade) ? payload.grade : "F",
    blocking: !payload.result.summary.passed,
    passed: integer(payload.passed),
    issues: integer(payload.issues),
    skipped: integer(payload.skipped),
    categories: payload.categories.filter((item) => CATEGORIES.has(item.category)).map((item) => ({
      category: item.category, score: integer(item.score),
    })),
    rules,
    topFixes: payload.topFixes.filter((fix) => known(catalog, fix.ruleId)).map((fix) => ({
      ruleId: fix.ruleId, fix: metadata(catalog, fix.ruleId).fix, points: integer(fix.points),
    })),
    passedChecks: payload.passedChecks.filter((id) => known(catalog, id)),
    skippedChecks: payload.result.coverage.rulesSkipped.map((item) => item.id).filter((id) => known(catalog, id)),
    inventoryCounts: payload.inventory ? {
      links: integer(payload.inventory.links.length),
      images: integer(payload.inventory.images.length),
    } : undefined,
    // Count unknown rules without carrying their potentially custom identifiers.
    omittedRules: payload.rules.length - rules.length,
  };
}

export function shareSummaryForReport(summary) {
  return {
    ...summary,
    fileName: "Source details omitted",
    inventory: undefined,
    result: { coverage: { rulesSkipped: summary.skippedChecks.map((id) => ({ id, reason: "Source-specific reason omitted" })) } },
    shareSafe: true,
  };
}
