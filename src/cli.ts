#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { findConfigFile, loadConfigFile } from "./config.js";
import { checkHtml } from "./engine.js";
import { expandInputs, loadInput } from "./input/collect.js";
import { builtinRules, ruleCountsByCategory } from "./rules/registry.js";
import { formatGithub } from "./report/github.js";
import { formatHtml } from "./report/html.js";
import { formatJson } from "./report/json.js";
import { formatSarif } from "./report/sarif.js";
import { formatTerminal } from "./report/terminal.js";
import type { CheckResult, CompatMode, EspName, FailOn, PresetName, ReportFormat } from "./types.js";

const HELP = `Mail Gauge — deep pre-send checker for HTML email

Usage:
  mail-gauge [check] <file|dir|glob...> [options]
  mail-gauge rules
  mail-gauge explain <rule-id>
  mail-gauge init
  mail-gauge refresh-compat
  mail-gauge compat-info
  mail-gauge branches <file>
  mail-gauge compare <source.html> <received.eml>
  mail-gauge locale <variant.html...>

Options:
  --text <file>           Plain-text part for cross-checks
  --subject <text>        Subject line
  --preheader <text>      Preheader text
  --preset <name>         standard | marketing | transactional | strict
  --esp <name>            auto | marketo | liquid | handlebars | ampscript | eloqua | mailchimp | hubspot | velocity
  --format <name>         terminal | json | html | sarif | github
  --output <file>         Write the report to a file
  --config <file>         Config file path
  --fail-on <level>       error | warning | info | none
  --max-warnings <n>      Fail if warnings exceed n
  --live                  Enable SSRF-safe live link checks
  --auth                  Enable opt-in DKIM/SPF/DMARC/BIMI checks
  --sender-domain <name>  Sender domain for DNS-only auth checks
  --client-ip <ip>        Connecting IP for SPF on .eml input
  --scenario-data <file>  JSON data for sandboxed Liquid/Handlebars/Velocity renders
  --brief <file>          Campaign brief JSON
  --now <date>            Fixed current date for brief and offer checks
  --branches              Generate and run conditional branch scenarios
  --browser               Enable optional Playwright layout checks
  --screenshots <dir>     Write browser screenshots to a directory
  --no-scenarios          Disable personalisation scenarios
  --compat <mode>         critical | full | off
  --coverage              Print the coverage manifest
  --quiet                 Hide suggested fixes in terminal output
  --ignore <rule>         Disable a rule (repeatable)
  -h, --help              Show help
  -v, --version           Show version
`;

function readStdin(): string {
  return readFileSync(0, "utf8");
}

function formatReport(format: ReportFormat, results: CheckResult[], coverage: boolean, quiet: boolean): string {
  if (format === "json") return formatJson(results);
  if (format === "html") return formatHtml(results);
  if (format === "sarif") return formatSarif(results);
  if (format === "github") return formatGithub(results);
  return formatTerminal(results, { coverage, quiet });
}

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    allowPositionals: true,
    options: {
      text: { type: "string" },
      subject: { type: "string" },
      preheader: { type: "string" },
      preset: { type: "string" },
      esp: { type: "string" },
      format: { type: "string", default: "terminal" },
      output: { type: "string" },
      config: { type: "string" },
      "fail-on": { type: "string" },
      "max-warnings": { type: "string" },
      live: { type: "boolean", default: false },
      auth: { type: "boolean", default: false },
      "sender-domain": { type: "string" },
      "client-ip": { type: "string" },
      "scenario-data": { type: "string" },
      brief: { type: "string" },
      now: { type: "string" },
      branches: { type: "boolean", default: false },
      browser: { type: "boolean", default: false },
      screenshots: { type: "string" },
      "no-scenarios": { type: "boolean", default: false },
      compat: { type: "string" },
      coverage: { type: "boolean", default: false },
      quiet: { type: "boolean", default: false },
      ignore: { type: "string", multiple: true },
      help: { type: "boolean", short: "h", default: false },
      version: { type: "boolean", short: "v", default: false },
    },
  });

  if (values.help) {
    process.stdout.write(HELP);
    return 0;
  }
  if (values.version) {
    process.stdout.write("mail-gauge 0.2.0\n");
    return 0;
  }

  const { useFileSnapshot } = await import("./compat/data-node.js");
  useFileSnapshot();

  const command =
    positionals[0] === "check" ||
    positionals[0] === "rules" ||
    positionals[0] === "explain" ||
    positionals[0] === "init" ||
    positionals[0] === "refresh-compat" ||
    positionals[0] === "compat-info" ||
    positionals[0] === "branches" ||
    positionals[0] === "compare" ||
    positionals[0] === "locale"
      ? positionals[0]
      : "check";
  const rest = command === "check" && positionals[0] !== "check" ? positionals : positionals.slice(1);

  if (command === "rules") {
    const counts = ruleCountsByCategory();
    process.stdout.write(`Mail Gauge rules (${builtinRules.length})\n`);
    for (const [category, count] of Object.entries(counts)) {
      process.stdout.write(`  ${category}: ${count}\n`);
    }
    process.stdout.write("\n");
    for (const rule of builtinRules) {
      process.stdout.write(`${rule.meta.id.padEnd(32)} ${rule.meta.severity.padEnd(8)} ${rule.meta.title}\n`);
    }
    return 0;
  }

  if (command === "explain") {
    const id = rest[0];
    const rule = builtinRules.find((item) => item.meta.id === id);
    if (!rule) {
      process.stderr.write(`Unknown rule: ${id ?? ""}\n`);
      return 2;
    }
    process.stdout.write(`${rule.meta.id}\n${rule.meta.title}\n\n${rule.meta.summary}\n\nWhy: ${rule.meta.rationale}\nFix: ${rule.meta.fix}\n`);
    if (rule.meta.limitations) {
      process.stdout.write(`Limitations: ${rule.meta.limitations}\n`);
    }
    return 0;
  }

  if (command === "compat-info") {
    const { loadCaniemail } = await import("./compat/data.js");
    const snapshot = loadCaniemail();
    process.stdout.write(`Can I email snapshot ${snapshot.last_update_date}\n${snapshot.copyright}\n${snapshot.source}\n`);
    return 0;
  }

  if (command === "refresh-compat") {
    const { refreshCaniemail } = await import("./compat/refresh.js");
    const result = await refreshCaniemail();
    process.stdout.write(
      result.changed
        ? `Updated Can I email data to ${result.lastUpdateDate}.\n`
        : `Can I email data is already current (${result.lastUpdateDate}).\n`,
    );
    return 0;
  }

  if (command === "branches") {
    const file = rest[0];
    if (!file) {
      process.stderr.write("branches requires a template file.\n");
      return 2;
    }
    const { coverBranches, formatBranchCoverage } = await import("./templating/branches.js");
    const loaded = loadInput(file);
    const report = await coverBranches(loaded.html);
    process.stdout.write(formatBranchCoverage(report));
    return report.branches.every((branch) => branch.covered) ? 0 : 1;
  }

  if (command === "compare") {
    const [sourceFile, receivedFile] = rest;
    if (!sourceFile || !receivedFile) {
      process.stderr.write("compare requires a source file and a received .eml or HTML file.\n");
      return 2;
    }
    const { compareSourceAndReceived } = await import("./compare/received.js");
    const source = loadInput(sourceFile);
    const received = loadInput(receivedFile);
    const changes = compareSourceAndReceived(source.html, received.html);
    if (changes.length === 0) {
      process.stdout.write("No platform changes detected.\n");
      return 0;
    }
    for (const change of changes) {
      process.stdout.write(`${change.kind}: ${change.message}\n`);
    }
    return 1;
  }

  if (command === "locale") {
    if (rest.length < 2) {
      process.stderr.write("locale requires at least two HTML variants.\n");
      return 2;
    }
    const { auditLocales } = await import("./locale/audit.js");
    const variants = rest.map((file) => ({ file, html: loadInput(file).html }));
    const issues = auditLocales(variants, rest[0]);
    if (issues.length === 0) {
      process.stdout.write("Locale variants match.\n");
      return 0;
    }
    for (const issue of issues) {
      process.stdout.write(`${issue.file}: ${issue.message}\n`);
    }
    return 1;
  }

  if (command === "init") {
    const path = resolve("mail-gauge.config.json");
    if (existsSync(path)) {
      process.stderr.write("mail-gauge.config.json already exists.\n");
      return 2;
    }
    writeFileSync(
      path,
      `${JSON.stringify(
        {
          preset: "marketing",
          esp: "auto",
          failOn: "error",
          scenarios: true,
          liveLinks: false,
          compat: "critical",
          rules: {},
        },
        null,
        2,
      )}\n`,
    );
    process.stdout.write("Wrote mail-gauge.config.json\n");
    return 0;
  }

  const files = expandInputs(rest);
  if (files.length === 0) {
    process.stderr.write(HELP);
    return 2;
  }

  const firstFile = files.find((file) => file !== "-");
  const configStart = firstFile ? dirname(firstFile) : process.cwd();
  const configPath = values.config ?? findConfigFile(configStart) ?? findConfigFile();
  const fileConfig = configPath ? await loadConfigFile(configPath) : {};
  const textOverride = values.text ? readFileSync(values.text, "utf8") : undefined;
  const results: CheckResult[] = [];
  const stdinHtml = files.includes("-") ? readStdin() : undefined;
  const scenarioVariants = values["scenario-data"]
    ? (await import("./templating/execute.js")).parseScenarioData(JSON.parse(readFileSync(values["scenario-data"], "utf8")))
    : [];

  for (const file of files) {
    const loaded = loadInput(file, stdinHtml);
    const baseOptions = {
      file: loaded.file,
      text: textOverride ?? loaded.text,
      subject: values.subject ?? loaded.subject,
      preheader: values.preheader,
      preset: values.preset as PresetName | undefined,
      esp: values.esp as EspName | "auto" | undefined,
      failOn: values["fail-on"] as FailOn | undefined,
      maxWarnings: values["max-warnings"] ? Number(values["max-warnings"]) : undefined,
      liveLinks: values.live,
      auth: values.auth,
      senderDomain: values["sender-domain"],
      clientIp: values["client-ip"],
      browser: values.browser,
      screenshotsDir: values.screenshots,
      now: values.now,
      brief: values.brief ? JSON.parse(readFileSync(values.brief, "utf8")) : undefined,
      branches: values.branches,
      scenarios: values["no-scenarios"] ? false : undefined,
      compat: values.compat as CompatMode | undefined,
      ignore: values.ignore,
      headers: loaded.headers,
      kind: loaded.kind,
      rawEml: loaded.rawEml,
    };
    const result = await checkHtml(loaded.html, baseOptions, fileConfig);
    results.push(result);

    if (scenarioVariants.length > 0) {
      const execute = await import("./templating/execute.js");
      const engineName = execute.detectExecutableEngine(loaded.html);
      if (!engineName) {
        throw new Error(`No Liquid, Handlebars, or Velocity subset markup was found in ${loaded.file}.`);
      }
      for (const variant of scenarioVariants.slice(0, 8)) {
        const rendered = await execute.renderTemplateVariant(loaded.html, engineName, variant.data);
        const renderedResult = await checkHtml(rendered, { ...baseOptions, file: `${loaded.file}#${variant.name}`, scenarios: false }, fileConfig);
        for (const finding of renderedResult.findings) {
          finding.scenario = variant.name;
        }
        results.push(renderedResult);
      }
    }
  }

  const format = (values.format ?? "terminal") as ReportFormat;
  const report = formatReport(format, results, Boolean(values.coverage), Boolean(values.quiet));
  if (values.output) {
    writeFileSync(values.output, report);
  } else {
    process.stdout.write(report);
  }

  return results.every((result) => result.summary.passed) ? 0 : 1;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`);
    process.exitCode = 2;
  });
