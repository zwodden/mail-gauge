import type { CampaignBrief, CheckOptions, CompatMode, EspName, FailOn, PresetName, Rule, Severity, TeamPolicy } from "./types.js";
import { DEFAULT_CLIENTS } from "./types.js";
import type { ResolvedConfig } from "./context.js";

export interface FileConfig {
  preset?: PresetName;
  esp?: EspName | "auto";
  clients?: string[];
  rules?: Record<string, Severity | "off">;
  ignore?: string[];
  scenarios?: boolean;
  liveLinks?: boolean;
  compat?: CompatMode;
  failOn?: FailOn;
  maxWarnings?: number;
  customRules?: Rule[];
  auth?: boolean;
  senderDomain?: string;
  clientIp?: string;
  knownAddresses?: string[];
  browser?: boolean;
  now?: string;
  brief?: CampaignBrief;
  policy?: TeamPolicy;
  branches?: boolean;
  region?: string;
}

function envValue(name: string): string | undefined {
  return typeof process === "undefined" ? undefined : process.env[name];
}

export function resolveConfig(options: CheckOptions = {}, fileConfig: FileConfig = {}): ResolvedConfig {
  const preset = options.preset ?? fileConfig.preset ?? (envValue("MAIL_GAUGE_PRESET") as PresetName | undefined) ?? "standard";
  const failOn =
    options.failOn ??
    fileConfig.failOn ??
    (envValue("MAIL_GAUGE_FAIL_ON") as FailOn | undefined) ??
    (preset === "strict" ? "warning" : "error");

  return {
    preset,
    esp: options.esp ?? fileConfig.esp ?? "auto",
    clients: options.clients ?? fileConfig.clients ?? [...DEFAULT_CLIENTS],
    rules: { ...(fileConfig.rules ?? {}), ...(options.rules ?? {}) },
    ignore: [...(fileConfig.ignore ?? []), ...(options.ignore ?? [])],
    scenarios: options.scenarios ?? fileConfig.scenarios ?? true,
    liveLinks: options.liveLinks ?? fileConfig.liveLinks ?? false,
    compat: options.compat ?? fileConfig.compat ?? "critical",
    failOn,
    maxWarnings: options.maxWarnings ?? fileConfig.maxWarnings,
    customRules: [...(fileConfig.customRules ?? []), ...(options.customRules ?? [])],
    auth: options.auth ?? fileConfig.auth ?? false,
    senderDomain: options.senderDomain ?? fileConfig.senderDomain,
    clientIp: options.clientIp ?? fileConfig.clientIp,
    knownAddresses: [...(fileConfig.knownAddresses ?? []), ...(options.knownAddresses ?? [])],
    browser: options.browser ?? fileConfig.browser ?? false,
    screenshotsDir: options.screenshotsDir,
    dnsRecords: options.dnsRecords,
    now: options.now ?? fileConfig.now,
    brief: options.brief ?? fileConfig.brief,
    policy: options.policy ?? fileConfig.policy,
    branches: options.branches ?? fileConfig.branches ?? false,
    region: options.region ?? fileConfig.region,
  };
}

export function ruleSeverity(
  ruleId: string,
  defaultSeverity: Severity,
  config: ResolvedConfig,
  presetOverrides?: Partial<Record<PresetName, Severity | "off">>,
): Severity | "off" {
  if (config.ignore.includes(ruleId)) {
    return "off";
  }
  const configured = config.rules[ruleId];
  if (configured) {
    return configured;
  }
  const presetValue = presetOverrides?.[config.preset];
  if (presetValue) {
    return presetValue;
  }
  if (config.preset === "transactional") {
    if (ruleId === "compliance-unsubscribe" || ruleId === "plaintext-unsubscribe" || ruleId.startsWith("eml-list-unsubscribe") || ruleId === "eml-one-click") {
      return "off";
    }
    if (ruleId.startsWith("tracking-utm-")) {
      return "off";
    }
  }
  if (config.preset === "marketing" && (ruleId.startsWith("compliance-") || ruleId.startsWith("eml-"))) {
    return ruleId === "eml-reply-to" ? "warning" : "error";
  }
  if (config.preset !== "marketing" && ruleId === "tracking-utm-missing") {
    return "info";
  }
  if (config.preset === "strict" && defaultSeverity === "info") {
    return "warning";
  }
  return defaultSeverity;
}
