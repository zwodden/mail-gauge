import { parentPort, workerData } from "node:worker_threads";
import { Liquid } from "liquidjs";
import Handlebars from "handlebars";
import { renderVelocitySubset } from "./velocity.js";

interface WorkerInput {
  engine: "liquid" | "handlebars" | "velocity";
  source: string;
  data: Record<string, unknown>;
  timeoutMs: number;
  maxOutputBytes: number;
}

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

async function render(input: WorkerInput): Promise<string> {
  if (input.engine === "velocity") return renderVelocitySubset(input.source, input.data);
  if (input.engine === "liquid") {
    const engine = new Liquid({
      fs: blockedFs as never,
      root: [],
      layouts: [],
      partials: [],
      relativeReference: false,
      ownPropertyOnly: true,
      strictFilters: false,
      renderLimit: input.timeoutMs,
      parseLimit: input.maxOutputBytes,
      memoryLimit: 1_000_000,
    });
    return String(await engine.parseAndRender(input.source, input.data));
  }
  const runtime = Handlebars.create();
  runtime.registerHelper("helperMissing", () => "");
  const template = runtime.compile(input.source, { strict: false, noEscape: false, preventIndent: true });
  return template(input.data);
}

const input = workerData as WorkerInput;
render(input)
  .then((html) => {
    if (new TextEncoder().encode(html).length > input.maxOutputBytes) {
      parentPort?.postMessage({ error: `Rendered template exceeded the ${input.maxOutputBytes}-byte output limit.` });
      return;
    }
    parentPort?.postMessage({ html });
  })
  .catch((error: unknown) => {
    parentPort?.postMessage({ error: error instanceof Error ? error.message : String(error) });
  });
