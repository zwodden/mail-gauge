export { compareApprovedVersion } from "./baseline/compare.js";
export { analyzeExperiment } from "./ab/experiment.js";
export { checkJourney } from "./journey/check.js";
export { parseAudience, measureAudienceImpact } from "./audience/impact.js";
export { compareAudienceLists } from "./audience/overlap.js";
export { compareSourceAndReceived } from "./compare/received.js";
export { auditLocales } from "./locale/audit.js";
export { compareLandingContent } from "./landing/facts.js";
export { scanTemplates, isPersonalizationField } from "./templating/scan.js";
export { applyScenario } from "./templating/scenarios.js";
export { compareVariants } from "./ab/compare.js";
export { previewInbox } from "./inbox/preview.js";
export { previewDocument } from "./preview/document.js";
export { checkHtml } from "./engine.js";
export { formatHtml } from "./report/html.js";
export { scoreFindings, pointsRecovered, letterGrade, SCORE_CATEGORIES } from "./report/score.js";
export { applySafeFixes } from "./fix/safe.js";
export { collectInventory } from "./inventory/collect.js";
export { DEFAULT_CLIENTS } from "./types.js";
export { loadCaniemail } from "./compat/data.js";
export { MAIL_GAUGE_VERSION } from "./version.js";
export { builtinRules } from "./rules/registry.js";

import { builtinRules } from "./rules/registry.js";

export function ruleCatalog() {
  return builtinRules.map((rule) => rule.meta);
}
