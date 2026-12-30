import { build } from "esbuild";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

await build({
  entryPoints: [join(root, "src", "playground.ts")],
  bundle: true,
  format: "esm",
  platform: "browser",
  outfile: join(root, "playground", "mail-gauge.js"),
  external: [
    "mailauth",
    "playwright",
    "./auth/check.js",
    "../auth/check.js",
    "./live/check.js",
    "../live/check.js",
    "./browser/layout.js",
    "../browser/layout.js",
    "./templating/branches.js",
    "./templating/execute.js",
    "../templating/execute.js",
    "./compat/data-node.js",
  ],
  plugins: [
    {
      name: "node-stubs",
      setup(buildApi) {
        buildApi.onResolve({ filter: /^node:/ }, (args) => ({ path: args.path, namespace: "node-stub" }));
        buildApi.onLoad({ filter: /.*/, namespace: "node-stub" }, () => ({
          contents: `
            export function readFileSync() { throw new Error("fs is unavailable in the playground"); }
            export function existsSync() { return false; }
            export const promises = {};
            export default {};
          `,
          loader: "js",
        }));
      },
    },
  ],
  logLevel: "info",
});
