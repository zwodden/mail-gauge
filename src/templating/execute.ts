import { Worker } from "node:worker_threads";
import { assertInputSize, MAX_HTML_BYTES } from "../limits.js";

export interface ScenarioVariant {
  name: string;
  data: Record<string, unknown>;
}

export interface RenderLimits {
  timeoutMs: number;
  maxOutputBytes: number;
}

const DEFAULT_LIMITS: RenderLimits = { timeoutMs: 2000, maxOutputBytes: 1_500_000 };

export function parseScenarioData(raw: unknown): ScenarioVariant[] {
  if (!raw || typeof raw !== "object") {
    throw new Error("Scenario data must be a JSON object.");
  }
  const record = raw as Record<string, unknown>;
  if (Array.isArray(record.variants)) {
    return record.variants.map((item, index) => {
      const variant = item as { name?: string; data?: Record<string, unknown> };
      return { name: variant.name ?? `variant-${index + 1}`, data: variant.data ?? {} };
    });
  }
  return Object.entries(record).map(([name, data]) => ({
    name,
    data: data && typeof data === "object" ? (data as Record<string, unknown>) : { value: data },
  }));
}

function renderInWorker(
  engine: "liquid" | "handlebars" | "velocity",
  source: string,
  data: Record<string, unknown>,
  limits: RenderLimits,
): Promise<string> {
  return new Promise((resolve, reject) => {
    assertInputSize(source, MAX_HTML_BYTES, "Template");
    if (!Number.isSafeInteger(limits.timeoutMs) || limits.timeoutMs <= 0 || limits.timeoutMs > 2_147_483_647 ||
        !Number.isSafeInteger(limits.maxOutputBytes) || limits.maxOutputBytes <= 0) {
      throw new Error("Template limits must be positive, finite integers within timer range.");
    }
    const workerUrl = new URL(import.meta.url.endsWith(".ts") ? "./render-worker.ts" : "./render-worker.js", import.meta.url);
    const worker = new Worker(workerUrl, {
      resourceLimits: { maxOldGenerationSizeMb: 96, maxYoungGenerationSizeMb: 16, stackSizeMb: 4 },
      workerData: { engine, source, data, timeoutMs: limits.timeoutMs, maxOutputBytes: limits.maxOutputBytes },
      execArgv: import.meta.url.endsWith(".ts") ? ["--import", "tsx"] : [],
    });
    let finished = false;
    const finish = (error?: Error, html?: string) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      void worker.terminate();
      if (error) reject(error);
      else resolve(html ?? "");
    };
    // Include worker startup in the wall-clock budget.
    const timer = setTimeout(() => finish(new Error(`Template render exceeded ${limits.timeoutMs}ms.`)), limits.timeoutMs);
    worker.once("message", (message: { html?: string; error?: string }) => {
      if (typeof message.html === "string") finish(undefined, message.html);
      else finish(new Error(message.error || "Template worker returned no output."));
    });
    worker.once("error", (error: Error) => finish(error));
    worker.once("exit", (code) => finish(new Error(`Template worker exited without a result (code ${code}).`)));
  });
}

export async function renderLiquid(source: string, data: Record<string, unknown>, limits: RenderLimits = DEFAULT_LIMITS): Promise<string> {
  return renderInWorker("liquid", source, data, limits);
}

export async function renderHandlebars(source: string, data: Record<string, unknown>, limits: RenderLimits = DEFAULT_LIMITS): Promise<string> {
  return renderInWorker("handlebars", source, data, limits);
}

export async function renderTemplateVariant(
  source: string,
  engine: "liquid" | "handlebars" | "velocity",
  data: Record<string, unknown>,
  limits: RenderLimits = DEFAULT_LIMITS,
): Promise<string> {
  return renderInWorker(engine, source, data, limits);
}

export function detectExecutableEngine(source: string): "liquid" | "handlebars" | "velocity" | undefined {
  if (/\{%-?\s*(if|unless|for|assign|capture)\b/.test(source) || /\{\{\s*[^}]*\|/.test(source)) {
    return "liquid";
  }
  if (/\{\{\s*[#/]/.test(source)) {
    return "handlebars";
  }
  if (/#(?:if|foreach|set)\s*\(/.test(source)) {
    return "velocity";
  }
  return undefined;
}
