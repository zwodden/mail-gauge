import { Liquid } from "liquidjs";
import Handlebars from "handlebars";
import { renderVelocitySubset } from "./velocity.js";

export interface ScenarioVariant {
  name: string;
  data: Record<string, unknown>;
}

export interface RenderLimits {
  timeoutMs: number;
  maxOutputBytes: number;
}

const DEFAULT_LIMITS: RenderLimits = { timeoutMs: 250, maxOutputBytes: 1_500_000 };

function denyFs(): never {
  throw new Error("Template execution cannot read the filesystem.");
}

const blockedFs = {
  sep: "/",
  dirname: () => ".",
  resolve: (...parts: string[]) => parts.join("/"),
  existsSync: () => false,
  exists: async () => false,
  readFileSync: denyFs,
  readFile: async () => denyFs(),
  contains: async () => false,
};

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

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`Template render exceeded ${timeoutMs}ms.`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function renderLiquid(source: string, data: Record<string, unknown>, limits: RenderLimits = DEFAULT_LIMITS): Promise<string> {
  const engine = new Liquid({
    fs: blockedFs as never,
    root: [],
    layouts: [],
    partials: [],
    relativeReference: false,
    ownPropertyOnly: true,
    strictFilters: false,
    renderLimit: limits.timeoutMs,
    parseLimit: limits.maxOutputBytes,
    memoryLimit: 1_000_000,
  });
  const html = await withTimeout(engine.parseAndRender(source, data), limits.timeoutMs + 50);
  return assertOutput(String(html), limits);
}

export async function renderHandlebars(source: string, data: Record<string, unknown>, limits: RenderLimits = DEFAULT_LIMITS): Promise<string> {
  const runtime = Handlebars.create();
  runtime.registerHelper("helperMissing", () => "");
  const template = runtime.compile(source, { strict: false, noEscape: false, preventIndent: true });
  const started = Date.now();
  const html = template(data);
  if (Date.now() - started > limits.timeoutMs) {
    throw new Error(`Template render exceeded ${limits.timeoutMs}ms.`);
  }
  return assertOutput(html, limits);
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
