import type { CheckContext } from "./context.js";
import type { AuthSummary } from "./auth/results.js";

export type Severity = "error" | "warning" | "info";

export type FailOn = "error" | "warning" | "info" | "none";

export type PresetName = "standard" | "marketing" | "transactional" | "strict";

export type EspName =
  | "generic"
  | "marketo"
  | "liquid"
  | "handlebars"
  | "ampscript"
  | "eloqua"
  | "mailchimp"
  | "hubspot"
  | "velocity"
  | "braze"
  | "klaviyo"
  | "iterable"
  | "pardot";

export type ReportFormat = "terminal" | "json" | "html" | "sarif" | "github";

export type CompatMode = "critical" | "full" | "off";

export interface SourceLocation {
  line: number;
  column: number;
  endLine?: number;
  endColumn?: number;
}

export interface Finding {
  ruleId: string;
  severity: Severity;
  message: string;
  fix: string;
  file: string;
  line: number;
  column: number;
  endLine?: number;
  endColumn?: number;
  snippet?: string;
  clients?: string[];
  scenario?: string;
}

export interface CoverageManifest {
  rulesRun: string[];
  rulesSkipped: Array<{ id: string; reason: string }>;
  inputs: {
    html: boolean;
    text: boolean;
    subject: boolean;
    preheader: boolean;
    liveLinks: boolean;
    scenarios: boolean;
    headers: boolean;
    auth: boolean;
    browser: boolean;
  };
  detectedEsp: EspName[];
  clients: string[];
  notCovered: string[];
}

export interface CheckSummary {
  errors: number;
  warnings: number;
  infos: number;
  passed: boolean;
}

export interface CheckResult {
  file: string;
  findings: Finding[];
  summary: CheckSummary;
  coverage: CoverageManifest;
  htmlBytes: number;
  detectedEsp: EspName[];
}

export interface RuleMeta {
  id: string;
  category: string;
  severity: Severity;
  title: string;
  summary: string;
  rationale: string;
  fix: string;
  limitations?: string;
}

export interface CheckOptions {
  file?: string;
  text?: string;
  subject?: string;
  preheader?: string;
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
  headers?: Record<string, string>;
  kind?: "html" | "eml" | "stdin";
  rawEml?: string;
  auth?: boolean;
  senderDomain?: string;
  clientIp?: string;
  knownAddresses?: string[];
  browser?: boolean;
  screenshotsDir?: string;
  dnsRecords?: Record<string, string[]>;
  browserIssues?: Array<{ ruleId: string; message: string }>;
  authSummary?: AuthSummary;
  now?: string;
  brief?: CampaignBrief;
  policy?: TeamPolicy;
  branches?: boolean;
  branchCoverage?: BranchCoverage;
  region?: string;
}

export interface CampaignBrief {
  now?: string;
  dates?: Array<string | { text: string; date?: string }>;
  prices?: string[];
  offerCodes?: string[];
  links?: string[];
  requiredText?: string[];
  forbiddenText?: string[];
  offerExpires?: string;
}

export interface TeamPolicy {
  approvedDomains?: string[];
  requiredFooterLinks?: string[];
  utm?: {
    source?: string;
    medium?: string;
    campaign?: string;
    content?: string;
    term?: string;
  };
  bannedWords?: string[];
}

export interface BranchCoverage {
  engine: "liquid" | "handlebars" | "velocity";
  scenarios: Array<{ name: string; data: Record<string, unknown> }>;
  branches: Array<{ id: string; label: string; covered: boolean; scenario?: string }>;
}

export interface Rule {
  meta: RuleMeta;
  check: (ctx: CheckContext) => FindingDraft[] | Promise<FindingDraft[]>;
}

export interface FindingDraft {
  message: string;
  fix?: string;
  line?: number;
  column?: number;
  endLine?: number;
  endColumn?: number;
  snippet?: string;
  clients?: string[];
  scenario?: string;
  severity?: Severity;
}

export const DEFAULT_CLIENTS = [
  "outlook.windows",
  "outlook.outlook-com",
  "gmail.desktop-webmail",
  "gmail.ios",
  "apple-mail.macos",
  "apple-mail.ios",
  "yahoo.desktop-webmail",
] as const;

export const NOT_COVERED = [
  "Pixel-perfect rendering or screenshots in real email clients",
  "Inbox placement, spam-folder delivery, or sender reputation",
  "Default runs do not query DNS or launch a browser. Use --auth and --browser for those checks",
  "Seed-list inbox placement and paid rendering services",
  "Actual ESP send-time rendering of every proprietary function",
  "Image visual content, OCR, or whether alt text describes the picture accurately",
  "Legal review of consent, CAN-SPAM, GDPR, or CASL beyond basic footer signals",
  "AMP for Email runtime behaviour",
  "CSS support for clients outside the configured client list",
];
