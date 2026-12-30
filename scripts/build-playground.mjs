import { build } from "esbuild";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const playground = join(root, "playground");
const samples = join(playground, "samples");

await build({
  entryPoints: [join(root, "src", "playground.ts")],
  bundle: true,
  format: "esm",
  platform: "browser",
  outfile: join(playground, "mail-gauge.generated.js"),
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

mkdirSync(samples, { recursive: true });

const sampleFiles = [
  ["examples/clean/welcome.html", "welcome.html"],
  ["examples/broken/campaign.html", "broken.html"],
  ["examples/marketo/template.html", "marketo.html"],
];

for (const [from, to] of sampleFiles) {
  copyFileSync(join(root, from), join(samples, to));
}

writeFileSync(
  join(samples, "index.json"),
  `${JSON.stringify(
    [
      {
        id: "welcome",
        label: "Clean welcome",
        file: "welcome.html",
        subject: "Your October tasting box is reserved",
        preheader: "Your October tasting box ships Friday. See the roast notes and delivery window.",
      },
      {
        id: "broken",
        label: "Broken campaign",
        file: "broken.html",
        subject: "",
        preheader: "",
      },
      {
        id: "marketo",
        label: "Marketo template",
        file: "marketo.html",
        subject: "Your October tasting box is reserved",
        preheader: "Your October tasting box ships Friday. See the roast notes.",
      },
    ],
    null,
    2,
  )}\n`,
);

const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
writeFileSync(join(playground, "version.txt"), `${version}\n`);
