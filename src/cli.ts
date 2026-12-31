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
import { MAIL_GAUGE_VERSION } from "./version.js";
import { isPreMailCheckInvocation } from "./command-name.js";

const COMMAND = isPreMailCheckInvocation() ? "premailcheck" : "mail-gauge";

const HELP = `PreMailCheck — deep pre-send checker for HTML email

Usage (premailcheck and mail-gauge are equivalent commands):
  ${COMMAND} [check] <file|dir|glob...> [options]
  ${COMMAND} rules
  ${COMMAND} explain <rule-id>
  ${COMMAND} init
  ${COMMAND} refresh-compat
  ${COMMAND} compat-info
  ${COMMAND} branches <file>
  ${COMMAND} compare <source.html> <received.eml>
  ${COMMAND} locale <variant.html...>
  ${COMMAND} audience <email> --audience <csv|json>
  ${COMMAND} landing <email> --url <https://...>
  ${COMMAND} simulate <email> --client outlook.windows
  ${COMMAND} fix <email> [--write]
  ${COMMAND} journey <step...> --journey <file>
  ${COMMAND} baseline save|check <email> --baseline <file>
  ${COMMAND} audit-platform marketo|klaviyo|hubspot [--folder id]
  ${COMMAND} ai-review <email>
  ${COMMAND} signoff <email> --reviewer <name>
  ${COMMAND} mcp
  ${COMMAND} render <file> --client fake-webmail
  ${COMMAND} inventory <file>
  ${COMMAND} received --mailbox gmail|outlook --message-key <key> --expect-id <Message-ID>
  ${COMMAND} received <message.eml> [--receiver <authserv-id>] [--placement inbox|spam|other|unknown]
                      [--expect-id <Message-ID>] [--capture <png> --client <label> --scheme light|dark]

Options:
  --text <file>           Plain-text part for cross-checks
  --subject <text>        Subject line
  --preheader <text>      Preheader text
  --preset <name>         standard | marketing | transactional | strict
  --esp <name>            auto | marketo | liquid | handlebars | ampscript | eloqua | mailchimp | hubspot | velocity | braze | klaviyo | iterable | pardot | generic
  --format <name>         terminal | json | html | sarif | github
  --output <file>         Write the report to a file
  --config <file>         Config file path
  --fail-on <level>       error | warning | info | none
  --max-warnings <n>      Fail if warnings exceed n
  --live                  Enable live link checks with address and redirect safeguards
  --auth                  Enable opt-in DKIM/SPF/DMARC/BIMI checks
  --sender-domain <name>  Sender domain for DNS-only auth checks
  --client-ip <ip>        Connecting IP for SPF on .eml input
  --scenario-data <file>  JSON data for worker-limited Liquid/Handlebars/Velocity subset
  --brief <file>          Campaign brief JSON
  --now <date>            Fixed current date for brief and offer checks
  --branches              Generate and run conditional branch scenarios
  --audience <file>       CSV or JSON audience export
  --url <url>             Landing page URL for the landing command
  --client <name>         Client id for simulate, for example outlook.windows
  --write                 Write safe fixes; default is a dry-run diff
  --journey <file>        Journey definition JSON
  --baseline <file>       Approved baseline JSON
  --folder <id>           Marketo folder id
  --reviewer <name>       Reviewer name for sign-off
  --region <name>         Privacy region profile: eu | uk | us | ca
  --ai                    Include optional AI review during check
  --browser               Enable optional Playwright layout checks
  --screenshots <dir>     Write browser screenshots to a directory
  --no-scenarios          Disable personalisation scenarios
  --compat <mode>         critical | full | off
  --coverage              Print the coverage manifest
  --scheme <name>         light | dark | both, for the render command
  --send                  Send through SMTP or an ESP API before rendering
  --local-mail            Start a localhost IMAP+SMTP mailbox and deliver into it
  --provider <name>       litmus | email-on-acid, using the user's API key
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
      audience: { type: "string" },
      url: { type: "string" },
      client: { type: "string" },
      write: { type: "boolean", default: false },
      journey: { type: "string" },
      baseline: { type: "string" },
      folder: { type: "string" },
      reviewer: { type: "string" },
      region: { type: "string" },
      ai: { type: "boolean", default: false },
      from: { type: "string" },
      to: { type: "string" },
      variable: { type: "string", multiple: true },
      port: { type: "string" },
      history: { type: "string" },
      jurisdiction: { type: "string", multiple: true },
      "message-type": { type: "string" },
      disclosure: { type: "string", multiple: true },
      pack: { type: "string", multiple: true },
      provider: { type: "string" },
      sender: { type: "string" },
      scheme: { type: "string" },
      send: { type: "boolean", default: false },
      mailbox: { type: "string" },
      "message-key": { type: "string" },
      receiver: { type: "string" },
      placement: { type: "string" },
      "expect-id": { type: "string" },
      capture: { type: "string" },
      "local-mail": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
      version: { type: "boolean", short: "v", default: false },
    },
  });

  if (values.help) {
    process.stdout.write(HELP);
    return 0;
  }
  if (values.version) {
    process.stdout.write(`${COMMAND} ${MAIL_GAUGE_VERSION}\n`);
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
    positionals[0] === "locale" ||
    positionals[0] === "audience" ||
    positionals[0] === "landing" ||
    positionals[0] === "simulate" ||
    positionals[0] === "fix" ||
    positionals[0] === "journey" ||
    positionals[0] === "baseline" ||
    positionals[0] === "audit-platform" ||
    positionals[0] === "ai-review" ||
    positionals[0] === "signoff" ||
    positionals[0] === "mcp" ||
    positionals[0] === "migrate" ||
    positionals[0] === "ab" ||
    positionals[0] === "reading-order" ||
    positionals[0] === "images-off" ||
    positionals[0] === "size" ||
    positionals[0] === "inbox" ||
    positionals[0] === "catch" ||
    positionals[0] === "health" ||
    positionals[0] === "compliance" ||
    positionals[0] === "pack" ||
    positionals[0] === "render" ||
    positionals[0] === "received" ||
    positionals[0] === "inventory"
      ? positionals[0]
      : "check";
  const rest = command === "check" && positionals[0] !== "check" ? positionals : positionals.slice(1);

  if (command === "received") {
    const file = rest[0];
    const mailbox = values.mailbox;
    if (mailbox !== undefined && mailbox !== "gmail" && mailbox !== "outlook") throw new Error("Choose gmail or outlook.");
    if (mailbox && (rest.length || values.placement !== undefined || !values["message-key"] || !values["expect-id"])) {
      throw new Error("Mailbox mode requires --message-key and --expect-id. Omit local files and --placement.");
    }
    if (!mailbox && (!file || rest.length !== 1 || !/\.eml$/i.test(file) || values["message-key"] !== undefined)) {
      throw new Error("received requires one original .eml file or explicit --mailbox mode.");
    }
    if (values.send || values.provider || values.auth || values.live || values.ai || values["local-mail"]) {
      throw new Error("Use check separately for authentication or live checks. Sending is disabled for received.");
    }
    if (!["terminal", "html", "json"].includes(values.format)) throw new Error("received supports terminal, html or json.");
    if (!values.capture && (values.client || values.scheme)) throw new Error("Use --client and --scheme with --capture.");
    const { inspectReceived, formatReceipt, formatReceiptHtml, MAX_CAPTURE_BYTES } = await import("./received/inspect.js");
    const { MAX_EML_BYTES } = await import("./limits.js");
    const { statSync } = await import("node:fs");
    const readBounded = (path: string, limit: number) => {
      const stat = statSync(path);
      if (!stat.isFile() || stat.size > limit) throw new Error("Input must be a regular file within the size limit.");
      return readFileSync(path);
    };
    const png = values.capture ? readBounded(values.capture, MAX_CAPTURE_BYTES) : undefined;
    const shared = { receiver: values.receiver, client: values.client, scheme: values.scheme, capture: png };
    const result = mailbox
      ? await (await import("./received/mailbox.js")).inspectMailbox({
          ...shared, mailbox, messageKey: values["message-key"]!, expectedMessageId: values["expect-id"]!,
          accessToken: process.env[mailbox === "gmail" ? "MAIL_GAUGE_GMAIL_ACCESS_TOKEN" : "MAIL_GAUGE_OUTLOOK_ACCESS_TOKEN"] ?? "",
        })
      : inspectReceived(readBounded(file!, MAX_EML_BYTES), {
          ...shared, placement: values.placement, expectedMessageId: values["expect-id"],
        });
    const output = values.format === "json" ? JSON.stringify(result, null, 2) + "\n"
      : values.format === "html" ? formatReceiptHtml(result, png) : formatReceipt(result);
    if (values.output) writeFileSync(values.output, output, { flag: "wx", mode: 0o600 });
    else process.stdout.write(output);
    return 0;
  }

  if (command === "rules") {
    const counts = ruleCountsByCategory();
    process.stdout.write(`PreMailCheck rules (${builtinRules.length})\n`);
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

  if (command === "migrate") {
    const file = rest[0];
    if (!file || !values.from || !values.to) {
      process.stderr.write("migrate requires an email, --from, and --to.\n");
      return 2;
    }
    const { checkMigration, formatMigration } = await import("./migrate/check.js");
    const report = checkMigration(loadInput(file).html, values.from as never, values.to as never);
    process.stdout.write(formatMigration(report));
    return report.leftovers.length > 0 ? 1 : 0;
  }

  if (command === "ab") {
    if (rest.length < 2) {
      process.stderr.write("ab requires two variant files.\n");
      return 2;
    }
    const { compareVariants, formatAb } = await import("./ab/compare.js");
    const report = compareVariants(loadInput(rest[0]!).html, loadInput(rest[1]!).html, values.variable ?? []);
    process.stdout.write(formatAb(report));
    return report.undeclared.length > 0 ? 1 : 0;
  }

  if (command === "reading-order" || command === "images-off") {
    const file = rest[0];
    if (!file) {
      process.stderr.write(`${command} requires an email.\n`);
      return 2;
    }
    const preview = await import("./preview/reading.js");
    const html = loadInput(file).html;
    if (command === "reading-order") {
      process.stdout.write(`${preview.readingOrder(html).map((item, index) => `${index + 1}. ${item}`).join("\n")}\n`);
    } else {
      process.stdout.write(preview.imagesOffPreview(html));
    }
    return 0;
  }

  if (command === "inventory") {
    const file = rest[0];
    if (!file) {
      process.stderr.write("inventory requires an email.\n");
      return 2;
    }
    const loaded = loadInput(file);
    const { collectInventory } = await import("./inventory/collect.js");
    const { formatInventory } = await import("./inventory/format.js");
    const inventory = collectInventory(loaded.html, { subject: values.subject ?? loaded.subject, preheader: values.preheader });
    if (values.format === "json") {
      process.stdout.write(`${JSON.stringify(inventory, null, 2)}\n`);
    } else {
      process.stdout.write(formatInventory(inventory));
    }
    return 0;
  }

  if (command === "size") {
    const file = rest[0];
    if (!file) {
      process.stderr.write("size requires an email.\n");
      return 2;
    }
    const { measureSizeBudget, formatSizeBudget } = await import("./size/budget.js");
    const report = measureSizeBudget(loadInput(file).html);
    process.stdout.write(formatSizeBudget(report));
    return report.clippingRisk ? 1 : 0;
  }

  if (command === "inbox") {
    const { previewInbox, formatInboxPreview } = await import("./inbox/preview.js");
    process.stdout.write(formatInboxPreview(previewInbox({
      sender: values.sender,
      subject: values.subject,
      preheader: values.preheader,
    })));
    return 0;
  }

  if (command === "catch") {
    const { startCatcher } = await import("./catcher/smtp.js");
    const port = values.port ? Number(values.port) : 2525;
    await startCatcher({
      port,
      onMessage: (summary) => process.stdout.write(`${summary}\n`),
    });
    process.stdout.write(`Catcher listening on 127.0.0.1:${port}\n`);
    return await new Promise(() => undefined);
  }

  if (command === "health") {
    const files = expandInputs(rest);
    if (files.length === 0) {
      process.stderr.write("health requires files or a directory.\n");
      return 2;
    }
    const { measureHealth, formatHealth } = await import("./health/history.js");
    const previous = values.history && existsSync(values.history) ? JSON.parse(readFileSync(values.history, "utf8")) : undefined;
    const report = await measureHealth(files.map((file) => ({ file, html: loadInput(file).html })), previous);
    process.stdout.write(formatHealth(report));
    if (values.history) writeFileSync(values.history, `${JSON.stringify(report.current, null, 2)}\n`);
    return 0;
  }

  if (command === "compliance") {
    const file = rest[0];
    if (!file || !values.jurisdiction?.length) {
      process.stderr.write("compliance requires an email and --jurisdiction.\n");
      return 2;
    }
    const { runCompliance } = await import("./compliance/engine.js");
    const loaded = loadInput(file);
    const result = runCompliance(loaded.html, {
      jurisdictions: values.jurisdiction,
      messageType: values["message-type"] === "transactional" ? "transactional" : "marketing",
      disclosures: values.disclosure,
    }, loaded.headers);
    process.stdout.write(result.matrix);
    for (const finding of result.findings) {
      process.stdout.write(`${finding.status}: ${finding.regulation}/${finding.requirement}: ${finding.message}\n`);
    }
    return result.findings.some((finding) => finding.status === "signal" || finding.status === "missing") ? 1 : 0;
  }

  if (command === "pack") {
    const file = rest[0];
    if (!file || !values.pack?.length) {
      process.stderr.write("pack requires an email and --pack.\n");
      return 2;
    }
    const { runPacks } = await import("./packs/engine.js");
    const findings = runPacks(loadInput(file).html, values.pack, values.disclosure ?? []);
    for (const finding of findings) process.stdout.write(`${finding.pack}: ${finding.message}\n`);
    if (findings.length === 0) process.stdout.write("Pack checks passed.\n");
    return findings.length === 0 ? 0 : 1;
  }

  if (command === "render") {
    const file = rest[0];
    if (!file) {
      process.stderr.write("render requires an HTML or .eml file.\n");
      return 2;
    }
    if (values["local-mail"] && (values.send || values.provider)) {
      throw new Error("--local-mail cannot be combined with --send or --provider.");
    }
    const loaded = loadInput(file);
    const { renderEmail } = await import("./render/run.js");
    const { formatRenderHtml, formatRenderJson } = await import("./render/report.js");
    const clients = (values.client ? values.client.split(",").map((item) => item.trim()).filter(Boolean) : ["fake-webmail"]);
    const schemes = values.scheme === "dark" ? ["dark"] as const : values.scheme === "both" ? ["light", "dark"] as const : ["light"] as const;
    const { scanTemplates } = await import("./templating/scan.js");
    const { renderScenarios } = await import("./templating/scenarios.js");
    const htmlVariants = [{ name: "default", html: loaded.html }];
    for (const scenario of renderScenarios(loaded.html, scanTemplates(loaded.html))) {
      htmlVariants.push({ name: scenario.name, html: scenario.html });
    }
    for (const extra of rest.slice(1)) {
      const variant = loadInput(extra);
      htmlVariants.push({ name: variant.file, html: variant.html });
    }
    const variants = htmlVariants.flatMap((variant) => schemes.map((scheme) => ({ ...variant, scheme })));
    const outputDir = values.output ?? "mail-gauge-render";
    const report = await renderEmail({
      file: loaded.file,
      html: loaded.html,
      subject: loaded.subject ?? values.subject,
      clients,
      variants,
      outputDir,
      send: Boolean(values.send),
      localMail: Boolean(values["local-mail"]),
      baselineDir: values.baseline,
    });
    if (values.provider === "litmus" || values.provider === "email-on-acid") {
      const providers = await import("./render/providers.js");
      const shots = values.provider === "litmus"
        ? await providers.requestLitmus(loaded.html)
        : await providers.requestEmailOnAcid(loaded.html);
      for (const shot of shots) {
        report.shots.push({
          client: shot.client,
          variant: "provider",
          scheme: "light",
          status: "provider",
          detail: `Provider returned ${shot.url || "no screenshot URL"}. PreMailCheck tests cover this path with mocks only.`,
          findings: [],
        });
      }
    }
    const formatted = values.format === "json" ? formatRenderJson(report) : formatRenderHtml(report);
    const reportPath = values.format === "json" ? `${outputDir}/report.json` : `${outputDir}/report.html`;
    const { mkdirSync } = await import("node:fs");
    mkdirSync(outputDir, { recursive: true });
    writeFileSync(reportPath, formatted);
    process.stdout.write(`Wrote ${reportPath}\n`);
    return report.shots.some((shot) => shot.status === "failed" || shot.status === "unsupported" || shot.status === "unverified") ? 1 : 0;
  }

  if (command === "mcp") {
    await import("./mcp.js");
    return 0;
  }

  if (command === "audience") {
    const file = rest[0];
    if (!file || !values.audience) {
      process.stderr.write("audience requires an email and --audience.\n");
      return 2;
    }
    const { parseAudience, measureAudienceImpact, formatAudienceImpact } = await import("./audience/impact.js");
    const loaded = loadInput(file);
    const rows = parseAudience(readFileSync(values.audience, "utf8"), values.audience);
    const report = await measureAudienceImpact(loaded.html, rows, { file: loaded.file, preset: values.preset as PresetName | undefined });
    process.stdout.write(formatAudienceImpact(report));
    return report.issues.length === 0 ? 0 : 1;
  }

  if (command === "landing") {
    const file = rest[0];
    if (!file || !values.url) {
      process.stderr.write("landing requires an email and --url.\n");
      return 2;
    }
    const { matchLandingPage } = await import("./landing/match.js");
    const loaded = loadInput(file);
    const brief = values.brief ? JSON.parse(readFileSync(values.brief, "utf8")) : undefined;
    const result = await matchLandingPage(values.url, loaded.html, brief);
    for (const finding of result.findings) process.stdout.write(`${finding}\n`);
    if (result.ok) process.stdout.write("Landing page matches the email facts that were checked.\n");
    return result.ok ? 0 : 1;
  }

  if (command === "simulate") {
    const file = rest[0];
    const client = values.client ?? "outlook.windows";
    if (!file) {
      process.stderr.write("simulate requires an email.\n");
      return 2;
    }
    const { simulateClient } = await import("./simulate/client.js");
    const loaded = loadInput(file);
    const result = simulateClient(loaded.html, client);
    process.stdout.write(`${result.label}\n`);
    for (const change of result.changes) process.stdout.write(`- ${change}\n`);
    if (values.output) writeFileSync(values.output, result.html);
    else process.stdout.write(result.html);
    return 0;
  }

  if (command === "fix") {
    const file = rest[0];
    if (!file) {
      process.stderr.write("fix requires an email.\n");
      return 2;
    }
    const { applySafeFixes, unifiedDiff, preservesProtectedMarkup } = await import("./fix/safe.js");
    const loaded = loadInput(file);
    const fixed = applySafeFixes(loaded.html);
    if (!preservesProtectedMarkup(loaded.html, fixed.html)) {
      process.stderr.write("Safe fix refused to change templating or MSO conditionals.\n");
      return 2;
    }
    process.stdout.write(unifiedDiff(loaded.html, fixed.html, loaded.file));
    if (values.write) {
      writeFileSync(file, fixed.html);
      process.stdout.write(`Wrote ${file}\n`);
    } else {
      process.stdout.write("Dry run. Pass --write to overwrite the file.\n");
    }
    return 0;
  }

  if (command === "journey") {
    if (!values.journey || rest.length === 0) {
      process.stderr.write("journey requires step files and --journey.\n");
      return 2;
    }
    const { checkJourney } = await import("./journey/check.js");
    const definition = JSON.parse(readFileSync(values.journey, "utf8")) as {
      steps: Array<{ file: string; subject?: string; links?: string[]; offer?: string }>;
    };
    const steps = definition.steps.map((step) => {
      const loaded = loadInput(step.file);
      return { ...step, html: loaded.html, subject: step.subject ?? loaded.subject };
    });
    const findings = checkJourney(steps);
    for (const finding of findings) process.stdout.write(`${finding.file}: ${finding.message}\n`);
    if (findings.length === 0) process.stdout.write("Journey checks passed.\n");
    return findings.length === 0 ? 0 : 1;
  }

  if (command === "baseline") {
    const action = rest[0];
    const file = rest[1];
    if ((action !== "save" && action !== "check") || !file || !values.baseline) {
      process.stderr.write("baseline requires save|check, an email, and --baseline.\n");
      return 2;
    }
    const { createBaseline, compareBaseline, hashText } = await import("./baseline/guard.js");
    const loaded = loadInput(file);
    let visualHash: string | undefined;
    if (values.browser) {
      const { runBrowserLayout } = await import("./browser/layout.js");
      visualHash = hashText(JSON.stringify(await runBrowserLayout(loaded.html)));
    }
    if (action === "save") {
      writeFileSync(values.baseline, `${JSON.stringify(createBaseline(loaded.file, loaded.html, visualHash), null, 2)}\n`);
      process.stdout.write(`Wrote ${values.baseline}\n`);
      return 0;
    }
    const baseline = JSON.parse(readFileSync(values.baseline, "utf8"));
    const findings = compareBaseline(baseline, loaded.html, visualHash);
    for (const finding of findings) process.stdout.write(`${finding}\n`);
    if (findings.length === 0) process.stdout.write("Baseline matches.\n");
    return findings.length === 0 ? 0 : 1;
  }

  if (command === "audit-platform") {
    const platform = rest[0];
    const connectors = await import("./connectors/audit.js");
    const emails =
      platform === "marketo"
        ? await connectors.auditMarketo(values.folder ?? "")
        : platform === "klaviyo"
          ? await connectors.auditKlaviyo()
          : platform === "hubspot"
            ? await connectors.auditHubspot()
            : undefined;
    if (!emails) {
      process.stderr.write("audit-platform supports marketo, klaviyo, or hubspot.\n");
      return 2;
    }
    let failed = false;
    for (const email of emails) {
      const result = await checkHtml(email.html || "<html></html>", { file: `${platform}:${email.name}`, scenarios: false });
      process.stdout.write(`${email.name}: ${result.summary.errors} error(s), ${result.summary.warnings} warning(s)\n`);
      if (!result.summary.passed) failed = true;
    }
    return failed ? 1 : 0;
  }

  if (command === "ai-review") {
    const file = rest[0];
    if (!file) {
      process.stderr.write("ai-review requires an email.\n");
      return 2;
    }
    const { reviewWithAi } = await import("./ai/review.js");
    const loaded = loadInput(file);
    const findings = await reviewWithAi(loaded.html);
    for (const finding of findings) process.stdout.write(`${finding.message} [${finding.evidence}]\n`);
    if (findings.length === 0) process.stdout.write("No grounded AI findings.\n");
    return findings.length === 0 ? 0 : 1;
  }

  if (command === "signoff") {
    const file = rest[0];
    if (!file || !values.reviewer) {
      process.stderr.write("signoff requires an email and --reviewer.\n");
      return 2;
    }
    const { createSignoff } = await import("./signoff/report.js");
    const loaded = loadInput(file);
    const result = await checkHtml(loaded.html, { file: loaded.file, subject: loaded.subject, text: loaded.text });
    const report = createSignoff(result, loaded.html, values.reviewer);
    const output = `${JSON.stringify(report, null, 2)}\n`;
    if (values.output) writeFileSync(values.output, output);
    else process.stdout.write(output);
    return result.summary.passed ? 0 : 1;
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
      region: values.region,
      scenarios: values["no-scenarios"] ? false : undefined,
      compat: values.compat as CompatMode | undefined,
      ignore: values.ignore,
      headers: loaded.headers,
      kind: loaded.kind,
      rawEml: loaded.rawEml,
    };
    const result = await checkHtml(loaded.html, baseOptions, fileConfig);
    results.push(result);
    if (values.ai) {
      const { reviewWithAi } = await import("./ai/review.js");
      const aiFindings = await reviewWithAi(loaded.html);
      for (const finding of aiFindings) {
        result.findings.push({
          ruleId: finding.ruleId,
          severity: "warning",
          message: `${finding.message} Evidence: ${finding.evidence}`,
          fix: "Review the quoted email text.",
          file: loaded.file,
          line: 1,
          column: 1,
        });
      }
      result.summary.warnings += aiFindings.length;
      if (aiFindings.length > 0 && (result.summary.passed === false || fileConfig.failOn === "warning")) {
        result.summary.passed = false;
      }
    }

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
