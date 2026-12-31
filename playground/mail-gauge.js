// Keep the public module URL stable. Build the implementation from the locked
// source with npm run build:playground before serving this directory.
export {
  checkHtml, formatHtml, scoreFindings, pointsRecovered, letterGrade,
  SCORE_CATEGORIES, applySafeFixes, collectInventory, MAIL_GAUGE_VERSION,
  DEFAULT_CLIENTS, loadCaniemail, builtinRules, ruleCatalog, previewDocument, previewInbox, compareVariants, compareLandingContent, auditLocales, compareSourceAndReceived, parseAudience, measureAudienceImpact, compareAudienceLists, checkJourney, analyzeExperiment, compareApprovedVersion, scanTemplates, isPersonalizationField, applyScenario,
} from "./mail-gauge.generated.js";
