import { resolveConfig, ruleSeverity, type FileConfig } from "./config.js";
import type { CheckContext } from "./context.js";
import { parseDisableComments, isRuleDisabled } from "./disable.js";
import { MAX_FINDINGS_PER_RULE, MAX_HTML_BYTES, MAX_TEXT_BYTES, assertInputSize, utf8Bytes } from "./limits.js";
import { parseHtml } from "./parse/html.js";
import { maskMsoOnly, scanMso } from "./parse/mso.js";
import { builtinRules } from "./rules/registry.js";
import { maskTemplates, scanTemplates } from "./templating/scan.js";
import type { CheckOptions, CheckResult, CoverageManifest, Finding, Rule, Severity } from "./types.js";
import { NOT_COVERED } from "./types.js";
import { snippetAt } from "./locations.js";

function countBytes(source: string): number {
  return utf8Bytes(source);
}

function summarize(findings: Finding[], failOn: CheckContext["config"]["failOn"], maxWarnings?: number) {
  const errors = findings.filter((finding) => finding.severity === "error").length;
  const warnings = findings.filter((finding) => finding.severity === "warning").length;
  const infos = findings.filter((finding) => finding.severity === "info").length;
  let passed = true;
  if (failOn === "error" && errors > 0) passed = false;
  if (failOn === "warning" && (errors > 0 || warnings > 0)) passed = false;
  if (failOn === "info" && findings.length > 0) passed = false;
  if (maxWarnings !== undefined && warnings > maxWarnings) passed = false;
  return { errors, warnings, infos, passed };
}

export function createContext(html: string, options: CheckOptions = {}, fileConfig: FileConfig = {}): CheckContext {
  assertInputSize(html, MAX_HTML_BYTES, options.file ?? "HTML input");
  if (options.text !== undefined) {
    assertInputSize(options.text, MAX_TEXT_BYTES, "plain-text part");
  }
  const config = resolveConfig(options, fileConfig);
  const templates = scanTemplates(html);
  const mso = scanMso(html);
  const maskedTemplates = maskTemplates(html, templates);
  const masked = maskMsoOnly(maskedTemplates, mso);
  return {
    source: html,
    masked,
    file: options.file ?? "email.html",
    text: options.text,
    subject: options.subject,
    preheader: options.preheader,
    parsed: parseHtml(masked),
    mso,
    templates,
    config,
    htmlBytes: countBytes(html),
    headers: options.headers,
    kind: options.kind ?? "html",
    disable: parseDisableComments(html),
  };
}

export async function checkHtml(html: string, options: CheckOptions = {}, fileConfig: FileConfig = {}): Promise<CheckResult> {
  const ctx = createContext(html, options, fileConfig);
  const rules: Rule[] = [...builtinRules, ...ctx.config.customRules];
  const findings: Finding[] = [];
  const coverage: CoverageManifest = {
    rulesRun: [],
    rulesSkipped: [],
    inputs: {
      html: true,
      text: ctx.text !== undefined,
      subject: ctx.subject !== undefined,
      preheader: ctx.preheader !== undefined,
      liveLinks: ctx.config.liveLinks,
      scenarios: ctx.config.scenarios,
      headers: ctx.headers !== undefined,
    },
    detectedEsp: ctx.templates.detected,
    clients: ctx.config.clients,
    notCovered: NOT_COVERED,
  };

  for (const rule of rules) {
    const severity = ruleSeverity(rule.meta.id, rule.meta.severity, ctx.config);
    if (severity === "off") {
      coverage.rulesSkipped.push({ id: rule.meta.id, reason: "disabled by configuration or preset" });
      continue;
    }
    if (rule.meta.id === "link-live" && !ctx.config.liveLinks) {
      coverage.rulesSkipped.push({ id: rule.meta.id, reason: "live link checks are opt-in" });
      continue;
    }
    if (rule.meta.id === "compat-unsupported" && ctx.config.compat === "off") {
      coverage.rulesSkipped.push({ id: rule.meta.id, reason: "compatibility checks disabled" });
      continue;
    }
    if (rule.meta.id.startsWith("template-scenario-") && !ctx.config.scenarios) {
      coverage.rulesSkipped.push({ id: rule.meta.id, reason: "scenario evaluation disabled" });
      continue;
    }
    if (rule.meta.id.startsWith("eml-") && ctx.kind !== "eml") {
      coverage.rulesSkipped.push({ id: rule.meta.id, reason: "header checks require .eml input" });
      continue;
    }
    coverage.rulesRun.push(rule.meta.id);
    const drafts = (await rule.check(ctx)).slice(0, MAX_FINDINGS_PER_RULE);
    for (const draft of drafts) {
      const line = draft.line ?? 1;
      if (isRuleDisabled(ctx.disable, rule.meta.id, line)) {
        continue;
      }
      findings.push({
        ruleId: rule.meta.id,
        severity: (draft.severity ?? severity) as Severity,
        message: draft.message,
        fix: draft.fix ?? rule.meta.fix,
        file: ctx.file,
        line,
        column: draft.column ?? 1,
        endLine: draft.endLine,
        endColumn: draft.endColumn,
        snippet: draft.snippet ?? snippetAt(ctx.source, line),
        clients: draft.clients,
        scenario: draft.scenario,
      });
    }
  }

  findings.sort((a, b) => a.line - b.line || a.column - b.column || a.ruleId.localeCompare(b.ruleId));

  return {
    file: ctx.file,
    findings,
    summary: summarize(findings, ctx.config.failOn, ctx.config.maxWarnings),
    coverage,
    htmlBytes: ctx.htmlBytes,
    detectedEsp: ctx.templates.detected,
  };
}

export async function runRule(ruleId: string, html: string, options: CheckOptions = {}): Promise<Finding[]> {
  const result = await checkHtml(html, {
    ...options,
    rules: Object.fromEntries(builtinRules.concat(options.customRules ?? []).map((rule) => [rule.meta.id, rule.meta.id === ruleId ? rule.meta.severity : "off"])),
  });
  return result.findings.filter((finding) => finding.ruleId === ruleId);
}
