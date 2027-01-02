# PreMailCheck

**Every campaign deserves a preflight.**

PreMailCheck retains backwards compatibility with existing CLI, configuration, rule IDs and machine-readable report identifiers. [Brand guidelines](docs/brand.md) · [Repository map](docs/engineering/repository-map.md) · [Engineering handbook](docs/engineering/handbook.md). The standalone website and checker can be built with `npm run build:site` for local review or approved static hosting; output is `site-dist/`.

[![CI](https://github.com/zwodden/premailcheck/actions/workflows/ci.yml/badge.svg)](https://github.com/zwodden/premailcheck/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

PreMailCheck is a pre-send checker for HTML email. It reads the template you are about to send and reports client, accessibility, link, image, templating, compliance, and security problems. Each finding has a rule id, a location, an explanation, and a suggested fix.

Maintainer: Dineshkumar Manoharan ([zwodden](https://github.com/zwodden)).

Repository: [https://github.com/zwodden/premailcheck](https://github.com/zwodden/premailcheck)

A pass means the enabled rules found no blocking issues. It does not mean the email will render perfectly, reach the inbox, or satisfy every legal requirement.

## Contents

- [What it is](#what-it-is)
- [Requirements and install](#requirements-and-install)
- [Quick start](#quick-start)
- [Commands](#commands)
- [Configuration](#configuration)
- [Reports and exit codes](#reports-and-exit-codes)
- [GitHub Action and render workflows](#github-action-and-render-workflows)
- [Playground](#playground)
- [MCP and VS Code](#mcp-and-vs-code)
- [Platforms, regulations, and packs](#platforms-regulations-and-packs)
- [Privacy](#privacy)
- [Limitations](#limitations)
- [Troubleshooting](#troubleshooting)
- [Development](#development)
- [Roadmap](#roadmap)
- [License](#license)

## What it is

PreMailCheck is aimed at send-time failures that a CSS support table does not catch:

- A personalisation token with no fallback becomes `Hello ,` for some recipients.
- The HTML has an unsubscribe link, but the plain-text part does not.
- A campaign brief expects a date, price, or offer code that the email does not contain.
- A staging host or a private IP is still in a button.

It also covers marketing-ops checks that sit beside the HTML rules: campaign briefs, branch coverage, source-versus-received comparison, localisation, team policy, compliance matrices, industry packs, and optional self-hosted rendering.

The default `check` run stays offline. Network, DNS, browser, and rendering features are opt-in.

## Requirements and install

PreMailCheck needs Node.js 22 or newer. It is not published to npm.

Install the current development build from GitHub (not an npm registry release):

```bash
npm install github:zwodden/premailcheck
npx premailcheck --version
```

Global installation from GitHub:

```bash
npm install -g github:zwodden/premailcheck
premailcheck --version
```

The current package name is `premailcheck`; both `premailcheck` and `mail-gauge` CLI commands, and both MCP commands, run the same engine. Older pinned GitHub releases (for example `v0.5.0`) retain only the historical command names. The new command prints `premailcheck 0.6.0`; the legacy command keeps the `mail-gauge` version prefix. Existing configuration filenames, environment variables, rule IDs and JSON schemas remain compatible. See [distribution migration](docs/distribution-migration.md) for the import-name transition and release checks. Neither the new npm package nor the marketplace extension has been published.

From a clone:

```bash
git clone https://github.com/zwodden/premailcheck.git
cd premailcheck
npm install
npm run build
node dist/premailcheck-cli.js --version
```

## Quick start

From a clone, check the clean sample:

```bash
node dist/cli.js check examples/clean/welcome.html \
  --text examples/clean/welcome.txt \
  --subject "Your October tasting box is reserved" \
  --preheader "Your October tasting box ships Friday. See the roast notes and delivery window." \
  --preset marketing
```

That command exits `0` and prints:

```text
examples/clean/welcome.html
  No findings.
  PASS  0 error(s), 0 warning(s), 0 info
```

The broken sample exits `1`:

```bash
node dist/cli.js check examples/broken/campaign.html --preset marketing
```

After a GitHub install, the same checks are `npx premailcheck check ...`.

For development, use a current Node 22 LTS patch (22.12 or newer), Node 24 or Node 26. Vitest 5 requires one of those version lines. The CLI runtime targets Node 22 or later.

## Commands

`premailcheck --help` prints the command list. `check` is the default command, so `premailcheck email.html` and `premailcheck check email.html` are the same.

### check

```bash
premailcheck check <file|dir|glob...> [options]
```

Accepted inputs are HTML files, directories, globs, `.eml` files, and `-` for stdin.

Common options:

| Flag | Meaning |
| --- | --- |
| `--text <file>` | Plain-text part for cross-checks |
| `--subject <text>` | Subject line |
| `--preheader <text>` | Preheader text |
| `--preset <name>` | `standard`, `marketing`, `transactional`, or `strict` |
| `--esp <name>` | `auto`, `marketo`, `liquid`, `handlebars`, `ampscript`, `eloqua`, `mailchimp`, `hubspot`, `velocity`, `braze`, `klaviyo`, `iterable`, `pardot`, or `generic` |
| `--format <name>` | `terminal`, `json`, `html`, `sarif`, or `github` |
| `--output <file>` | Write the report to a file |
| `--config <file>` | Config file path |
| `--fail-on <level>` | `error`, `warning`, `info`, or `none` |
| `--max-warnings <n>` | Fail if warnings exceed n |
| `--brief <file>` | Campaign brief JSON |
| `--now <date>` | Fixed current date for brief and offer checks |
| `--branches` | Also fail on uncovered Liquid, Handlebars, or Velocity-subset branches |
| `--scenario-data <file>` | JSON data for worker-limited Liquid, Handlebars or Velocity-subset renders |
| `--no-scenarios` | Disable empty, long, and special-character personalisation checks |
| `--compat <mode>` | `critical`, `full`, or `off` |
| `--live` | Opt-in HTTP(S) checks with address filtering, redirect validation and a time budget |
| `--auth` | Opt-in DKIM, SPF, DMARC, and BIMI checks |
| `--sender-domain <name>` | Sender domain for DNS-only auth checks |
| `--client-ip <ip>` | Connecting IP for SPF on `.eml` input |
| `--browser` | Optional Playwright layout checks |
| `--screenshots <dir>` | Write browser screenshots |
| `--region <name>` | Privacy profile: `eu`, `uk`, `us`, or `ca` |
| `--ai` | Add optional AI review to the check |
| `--coverage` | Print the coverage manifest |
| `--quiet` | Hide suggested fixes in terminal output |
| `--ignore <rule>` | Disable a rule. Repeatable. |

Examples:

```bash
premailcheck check examples/clean
premailcheck check "examples/**/*.html"
premailcheck check examples/eml/welcome.eml --preset marketing
premailcheck check examples/brief/october.html --brief examples/brief/october.json --now 2026-10-10 --preset marketing
premailcheck check examples/branches/liquid.html --scenario-data examples/scenarios/liquid.json
premailcheck check examples/privacy/eu.html --region eu
```

`--scenario-data` works only when the file contains Liquid, Handlebars, or the documented Velocity subset. A Marketo-only template exits with an error.

Without `--text`, PreMailCheck warns that the plain-text part was not supplied. An `.eml` file supplies HTML, text, subject, and headers.

### rules and explain

```bash
premailcheck rules
premailcheck explain html-lang
```

This repository ships 150 rules. `explain` prints the title, summary, rationale, and fix for one rule id.

### init

```bash
premailcheck init
```

Writes `mail-gauge.config.json` in the current directory. It exits `2` if that file already exists.

### branches, compare, and locale

```bash
premailcheck branches examples/branches/liquid.html
premailcheck compare examples/compare/source.html examples/compare/received.eml
premailcheck locale examples/locale/en.html examples/locale/fr.html examples/locale/ar.html
```

`branches` generates scenarios for Liquid, Handlebars, and the Velocity subset. The sample above reports `4/4 covered` and exits `0`.

`compare` reports rewritten links, missing tags or CSS, leftover tokens, and size growth. The sample comparison exits `1`.

`locale` treats the first file as the source language and checks links, prices, `lang`, `dir`, and untranslated leftovers. The three sample locales print `Locale variants match.`

### Campaign brief

`--brief` checks expected dates, prices, offer codes, links, and required or forbidden text. `--now` fixes the current date.

```bash
premailcheck check examples/brief/october.html --brief examples/brief/october.json --now 2026-10-10
```

Without a brief, PreMailCheck still flags a weekday that does not match its date, an expired offer, and a copyright year earlier than the current year.

### compliance

```bash
premailcheck compliance examples/compliance/marketing.html \
  --jurisdiction can-spam \
  --message-type marketing \
  --disclosure "You are receiving this advertisement from Harbor and Pine."
```

`--jurisdiction` is repeatable. `--message-type` is `marketing` or `transactional`. The command prints the coverage matrix, then findings. Manual checklist items are printed and do not by themselves fail the command. A `signal` or `missing` finding exits `1`.

This is not legal advice. A pass is not proof of compliance.

### pack

```bash
premailcheck pack examples/packs/pharma.html --pack pharma
premailcheck pack examples/packs/event.html --pack events
premailcheck pack email.html --pack healthcare --disclosure "Team-approved disclosure"
```

`--pack` is repeatable. The pharma sample prints `Pack checks passed.`

### migrate and ab

```bash
premailcheck migrate examples/migrate/eloqua.html --from eloqua --to marketo
premailcheck ab examples/ab/variant-a.html examples/ab/variant-b.html --variable "October tasting box"
```

`migrate` accepts `eloqua`, `marketo`, `hubspot`, `klaviyo`, `sfmc`, and `braze`. It inventories source syntax and exits `1` when leftover source syntax remains. It does not rewrite the file.

`ab` compares two variants. `--variable` is repeatable. The sample exits `1` because a heading changed outside the declared variable.

### reading-order, images-off, size, and inbox

```bash
premailcheck reading-order examples/clean/welcome.html
premailcheck images-off examples/clean/welcome.html
premailcheck size examples/clean/welcome.html
premailcheck inbox --sender "Harbor and Pine" --subject "Your October tasting box is reserved" --preheader "See the roast notes"
```

Reading order follows document order. It is not a screen reader. `images-off` prints the HTML with images removed. `size` reports byte size and Gmail clipping risk, and exits `1` when clipping risk is present. The clean sample is 3665 bytes and reports no clipping risk. Inbox preview truncation is an approximation.

### catch and health

```bash
premailcheck catch --port 2525
premailcheck health examples/clean --history /tmp/mail-gauge-health.json
```

`catch` listens on `127.0.0.1` only and checks messages as they arrive. The default port is `2525`. `health` counts findings across files. `--history` reads and writes a JSON snapshot.

### received

```sh
node dist/cli.js received seed.eml --format json
node dist/cli.js received seed.eml --placement inbox --capture message.png --client "Apple Mail on macOS" --scheme dark --format html --output receipt.html
```

Use the original EML from a dedicated test mailbox. Local file inspection is offline. The report separates authentication-header claims, observed folder, MIME information and a manually supplied cropped screenshot. It cannot infer inbox placement from authentication or verify which window a screenshot depicts. Only supply `--placement` when observed. See [received-message testing](docs/received.md) for optional read-only Gmail and Microsoft Graph inspection of a single known message. Those integrations have mocked HTTP tests and need live validation with authorized test accounts.

### render

```sh
node dist/cli.js render examples/render/fake.html --client fake-webmail --scheme both --output mail-gauge-render
```

The default Chromium preview creates separate simulated captures per variant, blocks remote resources and requires Playwright. Rebuild the playground before serving a checkout. See [rendering and real-client testing](docs/render.md) for device requirements, dedicated mailbox setup, provider restrictions and transport settings. Unverified or unsupported adapters return a nonzero status. Webmail landing-page capture and automatic Outlook profile import are disabled. Use `received` to document real device screenshots.

### Other review commands

```bash
premailcheck audience examples/audience/welcome.html --audience examples/audience/recipients.csv
premailcheck landing examples/brief/october.html --url https://harborpine.example/reserve --brief examples/brief/october.json
premailcheck simulate examples/clean/welcome.html --client outlook.windows --output /tmp/outlook-approx.html
premailcheck fix examples/fix/missing-head.html
premailcheck journey examples/journey/step-1.html examples/journey/step-2.html --journey examples/journey/journey.json
premailcheck baseline save examples/clean/welcome.html --baseline /tmp/welcome.baseline.json
premailcheck baseline check examples/clean/welcome.html --baseline /tmp/welcome.baseline.json
premailcheck signoff examples/clean/welcome.html --reviewer "Ada Reviewer"
```

`audience` reads a CSV or JSON export and omits raw personal data. Reports contain only known rule IDs, static labels and per-rule row counts; no dynamic finding messages. The CLI accepts up to 500 rows (rejects larger input), does not run network, browser, branch or custom checks, and uses limited placeholder substitution. The sample exits `1`.

`landing` fetches the URL with the same SSRF protections as live link checks. It needs a public `https` URL.

`simulate` rewrites a small set of features that the compatibility snapshot marks unsupported. The output is labelled as an approximation. `--client` is a Can I email client id such as `outlook.windows`.

`fix` prints a diff for doctype, `lang`, charset, viewport, and color-scheme. It overwrites the file only with `--write`. It refuses a result that drops templating or MSO conditionals.

`journey` needs the step files and `--journey`. The sample prints `Journey checks passed.`

`signoff` writes a JSON report with the reviewer, timestamp, content hash, and finding counts.

### Connectors and AI review

```bash
premailcheck audit-platform marketo --folder 12
premailcheck audit-platform klaviyo
premailcheck audit-platform hubspot
premailcheck ai-review examples/clean/welcome.html
premailcheck check examples/clean/welcome.html --ai
```

Marketo needs `MARKETO_BASE_URL`, `MARKETO_CLIENT_ID`, and `MARKETO_CLIENT_SECRET`. Klaviyo needs `KLAVIYO_API_KEY`. HubSpot needs `HUBSPOT_TOKEN`. These connectors call read endpoints only. They were tested with mocked APIs, not live accounts.

AI review needs `MAIL_GAUGE_AI_KEY` or `OPENAI_API_KEY`. Optional variables are `MAIL_GAUGE_AI_BASE_URL` and `MAIL_GAUGE_AI_MODEL`. Findings whose quoted evidence is not in the email are dropped. Without a key, the command exits `2`.

### Compatibility data

```bash
premailcheck compat-info
premailcheck refresh-compat
```

`compat-info` prints the bundled Can I email snapshot date. The current snapshot date is `2026-09-16 13:05:00 +0000`. `refresh-compat` downloads the latest data and rewrites the snapshot when it changes.

### Authentication

```bash
premailcheck check message.eml --auth
premailcheck check email.html --auth --sender-domain harborpine.example
premailcheck check message.eml --auth --client-ip 203.0.113.10
```

`--auth` uses mailauth for message checks. SPF needs the actual sending IP and envelope sender. Use `--coverage` to inspect skipped checks. DNS-only record presence cannot establish successful authentication or alignment.

## Configuration

PreMailCheck looks for `mail-gauge.config.json`, `mail-gauge.config.js`, `mail-gauge.config.mjs`, `.mail-gaugerc.json`, and `.mail-gaugerc`. It also reads `MAIL_GAUGE_CONFIG`, `MAIL_GAUGE_PRESET`, and `MAIL_GAUGE_FAIL_ON`.

```json
{
  "preset": "marketing",
  "esp": "auto",
  "failOn": "error",
  "scenarios": true,
  "liveLinks": false,
  "compat": "critical",
  "rules": {
    "img-display-block": "off"
  }
}
```

Presets:

- `standard`: default severities
- `marketing`: unsubscribe, postal-address, and `.eml` header checks become errors
- `transactional`: unsubscribe, one-click, and UTM checks are not required
- `strict`: warnings fail the run, and info findings become warnings

Default `failOn` is `error`. The `strict` preset fails on warnings.

Team policy lives under `policy` in the config. The sample is [`examples/policy/mail-gauge.config.json`](examples/policy/mail-gauge.config.json). The JSON schema is [`docs/mail-gauge.config.schema.json`](docs/mail-gauge.config.schema.json).

```bash
premailcheck check examples/clean/welcome.html --config examples/policy/mail-gauge.config.json --preset marketing
```

Inline comments can disable a rule:

```html
<!-- mail-gauge-disable-file tracking-utm-missing -->
<!-- mail-gauge-disable-next-line img-alt -->
<!-- mail-gauge-disable link-empty -->
<a href="#">Placeholder during authoring</a>
<!-- mail-gauge-enable link-empty -->
```

Custom rules can be added from a JavaScript config. See [`examples/custom-rule/mail-gauge.config.mjs`](examples/custom-rule/mail-gauge.config.mjs).

## Reports and exit codes

```bash
premailcheck check email.html --format json
premailcheck check email.html --format html --output mail-gauge-report.html
premailcheck check email.html --format sarif --output mail-gauge.sarif
premailcheck check email.html --format github
```

Exit codes:

- `0`: passed the configured `failOn` threshold
- `1`: findings at or above the threshold, or a review command found a problem
- `2`: usage, config, or I/O error

## GitHub Action and render workflows

```yaml
- uses: actions/checkout@v4
- uses: zwodden/premailcheck@v0.5.0
  with:
    files: examples/clean/welcome.html
    preset: marketing
```

`zwodden/premailcheck@v0` follows the 0.x line. The action builds PreMailCheck from the action path, then checks the files in the caller workspace. Inputs are `files`, `preset`, and `fail-on`.

Render workflow templates are examples. They are not enabled by default:

- [`examples/workflows/render-ubuntu.yml`](examples/workflows/render-ubuntu.yml)
- [`examples/workflows/render-macos.yml`](examples/workflows/render-macos.yml)
- [`examples/workflows/render-windows.yml`](examples/workflows/render-windows.yml)
- [`examples/workflows/render-android.yml`](examples/workflows/render-android.yml)

The macOS Apple Mail job stays manual because a trial run on a GitHub-hosted runner hung.

## Playground

Use [PreMailCheck](https://zwodden.github.io/premailcheck/) directly. The `Playground Pages` workflow deploys the single-page website and checker to the repository Pages root.

To run it locally:

```bash
npm run build:playground
npx --yes serve playground
```

The playground checks HTML in the browser and previews it in a sandboxed frame. It does not upload the template. It runs the offline HTML rules only. The report shows a 0 to 100 score, grouped findings, passed checks, and an Inventory tab for links, UTMs, images, and content. `mail-gauge inventory email.html` prints that inventory. Export PDF, JSON, and HTML stay in the browser.

## MCP and VS Code

The MCP server exposes `check_email` and `list_rules` over standard newline-delimited UTF-8 JSON-RPC stdio (protocol version 2024-11-05). It also accepts the historical Content-Length framing for existing clients. Install the development package from GitHub before running the command; the npm registry package is not yet published.

```bash
npx --no-install premailcheck-mcp
```

From a clone, `mail-gauge mcp` starts the same server. Example client config:

```json
{
  "mcpServers": {
    "mail-gauge": {
      "command": "npx",
      "args": ["--no-install", "premailcheck-mcp"]
    }
  }
}
```

The VS Code extension is not published to the Visual Studio Marketplace. Install the CLI, then load the unpacked extension:

1. Install PreMailCheck from GitHub.
2. In VS Code, run **Extensions: Install from Location** and choose `editors/vscode`.
3. The extension first uses `PREMAILCHECK_CLI` if configured, then `MAIL_GAUGE_CLI`, otherwise looks for `premailcheck` on `PATH` and falls back to the legacy executable if missing.

The extension checks HTML files on open and save. It does not upload the email.

## Platforms, regulations, and packs

`--esp` can select Marketo, Eloqua, Salesforce Marketing Cloud, HubSpot, Braze, Klaviyo, Iterable, Pardot / Account Engagement, Liquid, Handlebars, AMPscript, Mailchimp, or Velocity. The support matrix and official sources are in [`docs/platforms.md`](docs/platforms.md).

Compliance jurisdictions:

`gdpr-eprivacy`, `uk-gdpr-pecr`, `can-spam`, `casl`, `australia-spam`, `india-dpdp`, `brazil-lgpd`, `singapore-pdpa-spam`, `japan-anti-spam`, `korea-network-act`, `south-africa-popia`, `ccpa-cpra`, `eaa`, `gmail-bulk`, `yahoo-bulk`, `microsoft-bulk`.

Details are in [`docs/compliance.md`](docs/compliance.md). This is not legal advice.

Industry packs:

`financial-services`, `insurance`, `healthcare`, `pharma`, `crypto`, `gambling`, `alcohol`, `education`, `ecommerce`, `travel`, `real-estate`, `recruitment`, `nonprofit`, `government`, `b2b-saas`, `events`.

Details are in [`docs/packs.md`](docs/packs.md). Packs check configured phrases and a few signals. They are not a full regulated review.

## Privacy

The default check reads local files and does not send the email anywhere.

Data leaves the machine only when you turn on a feature that needs the network:

- `--live` requests public links
- `--auth` queries DNS
- `landing` fetches the landing-page URL
- `refresh-compat` downloads Can I email data
- `audit-platform` calls Marketo, Klaviyo, or HubSpot with credentials from the environment
- `ai-review` and `--ai` send the HTML to the configured AI endpoint
- `received --mailbox` reads a selected test message through Gmail or Microsoft Graph using delegated OAuth
- `render --send` delivers the email through your SMTP server or ESP API
- `render --provider` sends the HTML to Litmus or Email on Acid with your API key
- experimental webmail adapters open Gmail, Outlook.com, or Yahoo with a saved session

The playground, the localhost catcher, and `--local-mail` stay on the machine. Credentials belong in environment variables, not in the repository.

## Limitations

- Client simulation, inbox truncation, reading order, and the byte-difference score are approximations.
- `--browser` is not Outlook desktop rendering.
- Self-hosted screenshots need the matching machine, session, or device. PreMailCheck does not operate a client farm.
- Gmail web, Outlook.com, and Yahoo web are experimental and unverified.
- Litmus and Email on Acid helpers were mock-tested only.
- Compliance and pack output are signals and checklists, not legal advice.
- Audience rendering substitutes simple merge fields. It does not execute every ESP language.
- Platform connectors were not tested against live accounts.
- A clean report does not prove inbox placement or sender reputation.

## Troubleshooting

**`premailcheck` is not found.** Install the current development package from GitHub, or use `node dist/premailcheck-cli.js` from a built clone. For an older pinned release, use the legacy `mail-gauge` executable.

**Playwright or Chromium is missing.** `--browser` and webmail rendering need Playwright and Chromium. Install them next to PreMailCheck:

```bash
npm install -g playwright
npx playwright install chromium
```

**`render` says a client is unsupported.** See [adapter requirements and alternatives](docs/render.md). The simulation needs Chromium and uses the supplied HTML directly.

**AI review or a platform audit exits immediately.** The required environment variable is missing.

**The playground page is blank.** Serve `playground/` over HTTP. Opening `index.html` as a file does not load the module bundle.

**Pages URL returns 404.** Enable GitHub Pages with Source set to GitHub Actions, then rerun the `Playground Pages` workflow.

## Development

```bash
npm install
npm run build
npm test
npm run lint
npm run check
```

`npm run check` runs lint, build, and tests. Rule docs are generated with `npm run docs:rules`.

See [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), and [SECURITY.md](SECURITY.md). Sample templates use fictional brands and `example` domains.

## Roadmap

Planned, not promised:

- Publish to npm when the maintainer's npm account is ready
- Publish the VS Code extension when the Marketplace publisher is ready
- A hosted test address for render checks
- A device-cloud adapter for iPhone Mail
- Live verification of Litmus and Email on Acid against real accounts

## License

MIT © 2026 Dineshkumar Manoharan
