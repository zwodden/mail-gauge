import type { Finding, RuleMeta, Severity } from "../types.js";

export const SCORE_CATEGORIES = [
  "Accessibility",
  "Outlook",
  "Dark mode",
  "Links",
  "Images",
  "Content",
  "Compliance",
  "Security",
  "Deliverability",
] as const;

export type ScoreCategory = (typeof SCORE_CATEGORIES)[number];

const CATEGORY_MAP: Record<string, ScoreCategory> = {
  a11y: "Accessibility",
  outlook: "Outlook",
  "dark-mode": "Dark mode",
  links: "Links",
  images: "Images",
  content: "Content",
  html: "Content",
  templating: "Content",
  marketo: "Content",
  plaintext: "Content",
  platform: "Content",
  brief: "Content",
  compliance: "Compliance",
  policy: "Compliance",
  privacy: "Compliance",
  security: "Security",
  spam: "Deliverability",
  tracking: "Deliverability",
  gmail: "Deliverability",
  size: "Deliverability",
  compat: "Deliverability",
  css: "Deliverability",
  responsive: "Deliverability",
  headers: "Deliverability",
  authentication: "Deliverability",
  browser: "Accessibility",
};

const ERROR_BASE = 12;
const WARNING_BASE = 4;
const ERROR_EXTRA = 1.5;
const WARNING_EXTRA = 0.8;
const CATEGORY_FLOOR = 40;
const CATEGORY_LOSS_CAP = 100 - CATEGORY_FLOOR;

export interface CategoryScore {
  category: ScoreCategory;
  score: number;
  penalty: number;
}

export interface RuleImpact {
  ruleId: string;
  severity: Severity;
  occurrences: number;
  points: number;
  fix: string;
}

export interface ScoreResult {
  score: number;
  grade: string;
  categories: CategoryScore[];
  impacts: RuleImpact[];
}

export function scoreCategoryFor(ruleCategory: string | undefined): ScoreCategory {
  return CATEGORY_MAP[ruleCategory ?? ""] ?? "Content";
}

export function letterGrade(score: number): string {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 55) return "D";
  return "F";
}

function worstSeverity(findings: Finding[]): Severity {
  if (findings.some((finding) => finding.severity === "error")) return "error";
  if (findings.some((finding) => finding.severity === "warning")) return "warning";
  return "info";
}

function rulePenalty(errors: number, warnings: number): number {
  if (errors > 0) return ERROR_BASE + (errors - 1) * ERROR_EXTRA + warnings * WARNING_EXTRA;
  if (warnings > 0) return WARNING_BASE + (warnings - 1) * WARNING_EXTRA;
  return 0;
}

export function scoreFindings(
  findings: Finding[],
  catalog: Map<string, Pick<RuleMeta, "category" | "fix" | "severity">>,
): ScoreResult {
  const grouped = new Map<string, Finding[]>();
  for (const finding of findings) {
    const list = grouped.get(finding.ruleId) ?? [];
    list.push(finding);
    grouped.set(finding.ruleId, list);
  }

  const impacts: RuleImpact[] = [];
  const rawLoss = new Map<ScoreCategory, number>();
  for (const category of SCORE_CATEGORIES) rawLoss.set(category, 0);

  for (const [ruleId, ruleFindings] of grouped) {
    const severity = worstSeverity(ruleFindings);
    const errors = ruleFindings.filter((finding) => finding.severity === "error").length;
    const warnings = ruleFindings.filter((finding) => finding.severity === "warning").length;
    const penalty = rulePenalty(errors, warnings);
    if (penalty <= 0) continue;
    const meta = catalog.get(ruleId);
    const category = scoreCategoryFor(meta?.category);
    rawLoss.set(category, (rawLoss.get(category) ?? 0) + penalty);
    impacts.push({
      ruleId,
      severity,
      occurrences: errors + warnings,
      points: penalty,
      fix: ruleFindings[0]?.fix ?? meta?.fix ?? "",
    });
  }

  const categories = SCORE_CATEGORIES.map((category) => {
    const penalty = Math.min(CATEGORY_LOSS_CAP, rawLoss.get(category) ?? 0);
    return { category, score: 100 - penalty, penalty };
  });

  const totalPenalty = categories.reduce((sum, item) => sum + item.penalty, 0);
  const score = Math.max(0, Math.round(100 - totalPenalty));
  impacts.sort((a, b) => b.points - a.points || a.ruleId.localeCompare(b.ruleId));

  return { score, grade: letterGrade(score), categories, impacts };
}

export function pointsRecovered(
  findings: Finding[],
  catalog: Map<string, Pick<RuleMeta, "category" | "fix" | "severity">>,
  ruleId: string,
): number {
  const before = scoreFindings(findings, catalog).score;
  const after = scoreFindings(
    findings.filter((finding) => finding.ruleId !== ruleId),
    catalog,
  ).score;
  return Math.max(0, after - before);
}
