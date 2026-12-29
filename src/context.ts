import type { CheckOptions, EspName, PresetName, Severity } from "./types.js";
import type { ParsedHtml } from "./parse/html.js";
import type { MsoScan } from "./parse/mso.js";
import type { TemplateScan } from "./templating/scan.js";
import type { DisableState } from "./disable.js";

export interface CheckContext {
  source: string;
  masked: string;
  file: string;
  text?: string;
  subject?: string;
  preheader?: string;
  parsed: ParsedHtml;
  mso: MsoScan;
  templates: TemplateScan;
  config: ResolvedConfig;
  htmlBytes: number;
  headers?: Record<string, string>;
  kind: "html" | "eml" | "stdin";
  disable: DisableState;
}

export interface ResolvedConfig {
  preset: PresetName;
  esp: EspName | "auto";
  clients: string[];
  rules: Record<string, Severity | "off">;
  ignore: string[];
  scenarios: boolean;
  liveLinks: boolean;
  compat: "critical" | "full" | "off";
  failOn: "error" | "warning" | "info" | "none";
  maxWarnings?: number;
  customRules: NonNullable<CheckOptions["customRules"]>;
}
