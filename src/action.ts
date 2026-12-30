import { appendFileSync } from "node:fs";
import { checkHtml } from "./engine.js";
import { expandInputs, loadInput } from "./input/collect.js";
import { formatGithub } from "./report/github.js";
import { formatTerminal } from "./report/terminal.js";
import { findConfigFile, loadConfigFile } from "./config.js";

async function run(): Promise<void> {
  const patterns = (process.env.MAIL_GAUGE_FILES ?? process.env.INPUT_FILES ?? "")
    .split(/[\n,]/)
    .map((value) => value.trim())
    .filter(Boolean);
  if (patterns.length === 0) {
    throw new Error("No files supplied. Set the files input.");
  }
  const files = expandInputs(patterns);
  const preset = (process.env.MAIL_GAUGE_PRESET ?? process.env.INPUT_PRESET ?? "standard") as "standard" | "marketing" | "transactional" | "strict";
  const configPath = findConfigFile();
  const fileConfig = configPath ? await loadConfigFile(configPath) : {};
  const results = [];
  for (const file of files) {
    const loaded = loadInput(file);
    results.push(
      await checkHtml(
        loaded.html,
        {
          file,
          text: loaded.text,
          subject: loaded.subject,
          headers: loaded.headers,
          kind: loaded.kind,
          preset,
          failOn: (process.env.INPUT_FAIL_ON as "error" | "warning" | undefined) ?? "error",
        },
        fileConfig,
      ),
    );
  }
  process.stdout.write(formatGithub(results));
  process.stdout.write(formatTerminal(results, { quiet: true }));
  const failed = results.some((result) => !result.summary.passed);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `passed=${failed ? "false" : "true"}\n`);
  }
  if (failed) {
    process.exitCode = 1;
  }
}

run().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exitCode = 2;
});
