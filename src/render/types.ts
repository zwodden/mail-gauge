import type { MailboxAccount } from "./mailbox.js";

export type ColorScheme = "light" | "dark";

export interface RenderVariant {
  name: string;
  html: string;
  scheme: ColorScheme;
}

export interface CaptureRequest {
  client: string;
  variant: RenderVariant;
  outputPath: string;
  subject?: string;
  local?: MailboxAccount;
}

export interface CaptureResult {
  client: string;
  variant: string;
  scheme: ColorScheme;
  status: "captured" | "unverified" | "unsupported" | "failed" | "provider";
  path?: string;
  detail: string;
}

export interface ClientAdapter {
  id: string;
  label: string;
  platforms: NodeJS.Platform[] | "any";
  capture(request: CaptureRequest): Promise<CaptureResult>;
}

export interface RenderShot extends CaptureResult {
  findings: Array<{ ruleId: string; severity: string; message: string }>;
  diffRatio?: number;
  baselineRatio?: number;
}

export interface RenderReport {
  file: string;
  shots: RenderShot[];
  disclaimer: string;
}
