import { createHash } from "node:crypto";
import type { CheckResult } from "../types.js";

export interface SignoffReport {
  reviewer: string;
  timestamp: string;
  contentHash: string;
  file: string;
  passed: boolean;
  errors: number;
  warnings: number;
  infos: number;
}

export function contentHash(html: string): string {
  return createHash("sha256").update(html).digest("hex");
}

export function createSignoff(result: CheckResult, html: string, reviewer: string, timestamp = new Date().toISOString()): SignoffReport {
  if (!reviewer.trim()) {
    throw new Error("Sign-off needs a reviewer name.");
  }
  return {
    reviewer: reviewer.trim(),
    timestamp,
    contentHash: contentHash(html),
    file: result.file,
    passed: result.summary.passed,
    errors: result.summary.errors,
    warnings: result.summary.warnings,
    infos: result.summary.infos,
  };
}
