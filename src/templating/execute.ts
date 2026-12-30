import { Worker } from "node:worker_threads";
import { renderVelocitySubset } from "./velocity.js";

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

function assertOutput(html: string, limits: RenderLimits): string {
  if (new TextEncoder().encode(html).length > limits.maxOutputBytes) {
    throw new Error(`Rendered template exceeded the ${limits.maxOutputBytes}-byte output limit.`);
  }
  return html;
}

function renderInWorker(
  engine: "liquid" | "handlebars",
  source: string,
  data: Record<string, unknown>,
  limits: RenderLimits,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const workerUrl = new URL(import.meta.url.endsWith(".ts") ? "./render-worker.ts" : "./render-worker.js", import.meta.url);
    const worker = new Worker(workerUrl, {
      workerData: { engine, source, data, timeoutMs: limits.timeoutMs, maxOutputBytes: limits.maxOutputBytes },
      execArgv: import.meta.url.endsWith(".ts") ? ["--import", "tsx"] : [],
    });
    let timer: NodeJS.Timeout | undefined;
    worker.once("online", () => {
      timer = setTimeout(() => {
        void worker.terminate();
        reject(new Error(`Template render exceeded ${limits.timeoutMs}ms.`));
      }, limits.timeoutMs);
    });
    worker.once("message", (message: { html?: string; error?: string }) => {
      if (timer) clearTimeout(timer);
      void worker.terminate();
      if (message.error) {
        reject(new Error(message.error));
        return;
      }
      resolve(message.html ?? "");
    });
    worker.once("error", (error) => {
      if (timer) clearTimeout(timer);
      reject(error);
    });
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
  if (engine === "liquid") return renderLiquid(source, data, limits);
  if (engine === "handlebars") return renderHandlebars(source, data, limits);
  return assertOutput(renderVelocitySubset(source, data), limits);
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
