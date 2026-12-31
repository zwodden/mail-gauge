import { resolveConfig, ruleSeverity, type FileConfig } from "./config-resolve.js";
import type { CheckContext } from "./context.js";
import { parseDisableComments, isRuleDisabled } from "./disable.js";
import { MAX_FINDINGS_PER_RULE, MAX_HTML_BYTES, MAX_TEXT_BYTES, assertInputSize, utf8Bytes } from "./limits.js";
import { parseHtml } from "./parse/html.js";
import { maskMsoOnly, scanMso } from "./parse/mso.js";
import { builtinRules } from "./rules/registry.js";
import { platformRuleApplies } from "./rules/platform.js";
import { looksLikeMarketoTemplate } from "./rules/marketo.js";
import { isPersonalizationField, maskTemplates, scanTemplates } from "./templating/scan.js";
import type { CheckOptions, CheckResult, CoverageManifest, Finding, Rule, Severity } from "./types.js";
import { NOT_COVERED } from "./types.js";
import { clientHasSupportData } from "./compat/data.js";
import { snippetAt } from "./locations.js";
import { parseAuthenticationResults } from "./auth/results.js";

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
  const parsed = parseHtml(masked);
  return {
    source: html,
    masked,
    file: options.file ?? "email.html",
    text: options.text,
    subject: options.subject,
    preheader: options.preheader,
    parsed,
    mso,
    templates,
    config,
    htmlBytes: countBytes(html),
    headers: options.headers,
    kind: options.kind ?? "html",
    disable: parseDisableComments(parsed.comments),
    rawEml: options.rawEml,
    now: parseNow(config.now ?? config.brief?.now),
    brief: config.brief,
    branchCoverage: options.branchCoverage,
  };
}

function parseNow(value: string | undefined): Date {
  if (!value) return new Date();
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid --now value: ${value}`);
  }
  return parsed;
}

async function attachOptionalChecks(ctx: CheckContext, options: CheckOptions): Promise<void> {
  const authenticationResults = parseAuthenticationResults(ctx.headers);
  if (options.authSummary) {
    ctx.auth = { ...options.authSummary, authenticationResults };
  } else if (ctx.config.auth) {
    const auth = await import("./auth/check.js");
    const resolver = ctx.config.dnsRecords ? auth.memoryResolver(ctx.config.dnsRecords) : undefined;
    if (ctx.rawEml) {
      ctx.auth = await auth.authenticateMessage(ctx.rawEml, {
        resolver,
        sender: ctx.headers?.["return-path"]?.trim().replace(/^<|>$/g, "") || undefined,
        ip: ctx.config.clientIp,
      });
    } else if (ctx.config.senderDomain) {
      ctx.auth = await auth.authenticateDomain(ctx.config.senderDomain, resolver);
    }
  }
  if (ctx.auth) {
    ctx.auth.authenticationResults = authenticationResults.length > 0 ? authenticationResults : ctx.auth.authenticationResults;
  } else if (authenticationResults.length > 0) {
    ctx.auth = {
      mode: "message",
      dkim: [],
      authenticationResults,
      notes: [],
    };
  }
  if (options.browserIssues) {
    ctx.browserIssues = options.browserIssues;
  } else if (ctx.config.browser) {
    const browser = await import("./browser/layout.js");
    ctx.browserIssues = await browser.runBrowserLayout(ctx.source, { screenshotsDir: ctx.config.screenshotsDir });
  }
  if (options.branchCoverage) {
    ctx.branchCoverage = options.branchCoverage;
  } else if (ctx.config.branches) {
    const branches = await import("./templating/branches.js");
    ctx.branchCoverage = await branches.coverBranches(ctx.source);
  }
}

function missingEvidence(id: string, ctx: CheckContext, options: CheckOptions): string | undefined {
  if (platformRuleApplies(id, ctx) === false) return "platform was not selected or detected";
  if (["marketo-element-id", "marketo-container", "marketo-module", "marketo-variable"].includes(id) && !looksLikeMarketoTemplate(ctx)) return "Marketo template markup was not supplied";
  if (id === "marketo-token-default" && !ctx.templates.tokens.some((token) => token.esp === "marketo" && /^(lead|company)\./i.test(token.name))) return "no Marketo lead or company tokens";
  if (id.startsWith("plaintext-") && id !== "plaintext-missing" && ctx.text === undefined) return "plain text was not supplied";
  if ((id === "content-subject" || id === "spam-all-caps-subject") && ctx.subject === undefined) return "subject was not supplied";
  if (id.startsWith("template-scenario-") && !ctx.templates.tokens.some(isPersonalizationField)) return "no supported personalization variables to simulate";
  if (id.startsWith("eml-") && !ctx.headers) return "message headers were not supplied";
  if (id === "eml-one-click" && !ctx.headers?.["list-unsubscribe"]) return "List-Unsubscribe is absent, see eml-list-unsubscribe";
  if (id === "auth-results") {
    return ctx.auth?.authenticationResults.length ? undefined : "Authentication-Results was not supplied";
  }
  const policy = ctx.config.policy;
  if (id === "policy-approved-domain" && !policy?.approvedDomains?.some((value) => value.trim())) return "approved domains were not configured";
  if (id === "policy-footer-link" && !policy?.requiredFooterLinks?.some((value) => value.trim())) return "required footer links were not configured";
  if (id === "policy-banned-word" && !policy?.bannedWords?.some((value) => value.trim())) return "banned words were not configured";
  if (id === "policy-utm" && !Object.values(policy?.utm ?? {}).some(Boolean)) return "UTM naming patterns were not configured";
  if (!id.startsWith("auth-")) return undefined;
  if (!ctx.auth || (!options.authSummary && !ctx.rawEml && !ctx.config.senderDomain)) return "no message or sender domain to authenticate";
  if (id === "auth-dkim" && (ctx.auth.mode !== "message" || ctx.kind !== "eml")) return "DKIM verification needs the received message";
  if (id === "auth-alignment" && (ctx.auth.mode !== "message" || !ctx.auth.dmarc)) return "message alignment evidence unavailable";
  if (id === "auth-spf" && !ctx.auth.spf) return "SPF needs a DNS record lookup or the connecting IP and envelope sender";
  if (id === "auth-dmarc" && !ctx.auth.dmarc) return "DMARC result unavailable";
  if (id === "auth-bimi" && !ctx.auth.bimi) return "BIMI result unavailable";
  return undefined;
}

export async function checkHtml(html: string, options: CheckOptions = {}, fileConfig: FileConfig = {}): Promise<CheckResult> {
  const ctx = createContext(html, options, fileConfig);
  await attachOptionalChecks(ctx, options);
  const rules: Rule[] = [...builtinRules, ...ctx.config.customRules];
  const findings: Finding[] = [];
  const clientsWithData = ctx.config.compat === "off" ? [] : ctx.config.clients.filter(clientHasSupportData);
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
      auth: ctx.config.auth,
      browser: ctx.config.browser,
    },
    detectedEsp: ctx.templates.detected,
    clients: ctx.config.clients,
    notCovered: ctx.config.compat !== "off" && clientsWithData.length !== ctx.config.clients.length
      ? [...NOT_COVERED, "One or more configured clients have no recognized support data in the bundled compatibility snapshot"]
      : NOT_COVERED,
  };

  for (const rule of rules) {
    if (ctx.disable.file.has("*") || ctx.disable.file.has(rule.meta.id.toLowerCase())) {
      coverage.rulesSkipped.push({ id: rule.meta.id, reason: "disabled by file-level comment" });
      continue;
    }
    const severity = ruleSeverity(rule.meta.id, rule.meta.severity, ctx.config);
    if (severity === "off") {
      coverage.rulesSkipped.push({ id: rule.meta.id, reason: "disabled by configuration or preset" });
      continue;
    }
    if (rule.meta.id === "link-live" && !ctx.config.liveLinks) {
      coverage.rulesSkipped.push({ id: rule.meta.id, reason: "live link checks are opt-in" });
      continue;
    }
    if (rule.meta.id === "compat-unsupported" && clientsWithData.length === 0) {
      const reason = ctx.config.compat === "off" ? "compatibility checks disabled"
        : ctx.config.clients.length === 0 ? "no target clients selected" : "no selected clients have recognized support data";
      coverage.rulesSkipped.push({ id: rule.meta.id, reason });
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
    if (rule.meta.id.startsWith("auth-") && rule.meta.id !== "auth-results" && !ctx.config.auth) {
      coverage.rulesSkipped.push({ id: rule.meta.id, reason: "DNS and DKIM checks are opt-in" });
      continue;
    }
    if (rule.meta.id === "auth-results" && ctx.kind !== "eml") {
      coverage.rulesSkipped.push({ id: rule.meta.id, reason: "Authentication-Results requires .eml input" });
      continue;
    }
    if (rule.meta.id.startsWith("browser-") && !ctx.config.browser) {
      coverage.rulesSkipped.push({ id: rule.meta.id, reason: "browser layout checks are opt-in" });
      continue;
    }
    if (rule.meta.id === "brief-match" && !ctx.brief) {
      coverage.rulesSkipped.push({ id: rule.meta.id, reason: "campaign brief was not supplied" });
      continue;
    }
    if (rule.meta.id.startsWith("policy-") && !ctx.config.policy) {
      coverage.rulesSkipped.push({ id: rule.meta.id, reason: "team policy was not configured" });
      continue;
    }
    if (rule.meta.id === "template-branch-coverage" && !ctx.config.branches) {
      coverage.rulesSkipped.push({ id: rule.meta.id, reason: "branch coverage is opt-in" });
      continue;
    }
    if (rule.meta.id.startsWith("privacy-") && !ctx.config.region) {
      coverage.rulesSkipped.push({ id: rule.meta.id, reason: "privacy region profile was not selected" });
      continue;
    }
    const reason = missingEvidence(rule.meta.id, ctx, options);
    if (reason) {
      coverage.rulesSkipped.push({ id: rule.meta.id, reason });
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
        severity: (ctx.config.rules[rule.meta.id] ?? draft.severity ?? severity) as Severity,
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
    rules: {
      ...Object.fromEntries(builtinRules.concat(options.customRules ?? []).filter((rule) => rule.meta.id !== ruleId).map((rule) => [rule.meta.id, "off"])),
      ...(options.rules?.[ruleId] ? { [ruleId]: options.rules[ruleId] } : {}),
    },
  });
  return result.findings.filter((finding) => finding.ruleId === ruleId);
}
