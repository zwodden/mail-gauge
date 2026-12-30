# Mail Gauge

[![CI](https://github.com/zwodden/mail-gauge/actions/workflows/ci.yml/badge.svg)](https://github.com/zwodden/mail-gauge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Mail Gauge is a pre-send checker for HTML email. It reads the template you are about to send and reports client, accessibility, link, image, templating, compliance, and security problems. Each finding has a rule id, a location, an explanation, and a suggested fix.

Maintainer: Dineshkumar Manoharan ([zwodden](https://github.com/zwodden)).

Repository: [https://github.com/zwodden/mail-gauge](https://github.com/zwodden/mail-gauge)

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

Mail Gauge is aimed at send-time failures that a CSS support table does not catch:

- A personalisation token with no fallback becomes `Hello ,` for some recipients.
- The HTML has an unsubscribe link, but the plain-text part does not.
- A campaign brief expects a date, price, or offer code that the email does not contain.
- A staging host or a private IP is still in a button.

It also covers marketing-ops checks that sit beside the HTML rules: campaign briefs, branch coverage, source-versus-received comparison, localisation, team policy, compliance matrices, industry packs, and optional self-hosted rendering.

The default `check` run stays offline. Network, DNS, browser, and rendering features are opt-in.

## Requirements and install

Mail Gauge needs Node.js 22 or newer. It is not published to npm.

Install a tagged release from GitHub:

```bash
npm install github:zwodden/mail-gauge#v0.5.0
npx mail-gauge --version
```

Global install:

```bash
npm install -g github:zwodden/mail-gauge#v0.5.0
mail-gauge --version
```

`npx` after a local install runs the same CLI. `npm install` from GitHub runs the `prepare` script, which builds `dist/`.

From a clone:

```bash
git clone https://github.com/zwodden/mail-gauge.git
cd mail-gauge
npm install
npm run build
node dist/cli.js --version
```

`--version` prints `mail-gauge 0.5.1`.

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

After a GitHub install, the same checks are `npx mail-gauge check ...`.

## Commands

`mail-gauge --help` prints the command list. `check` is the default command, so `mail-gauge email.html` and `mail-gauge check email.html` are the same.

### check

```bash
mail-gauge check <file|dir|glob...> [options]
```

Accepted inputs are HTML files, directories, globs, `.eml` files, and `-` for stdin.

Common options:

| Flag | Meaning |
| --- | --- |
| `--text <file>` | Plain-text part for cross-checks |
| `--subject <text>` | Subject line |
| `--preheader <text>` | Preheader text |
| `--preset <name>` | `standard`, `marketing`, `transactional`, or `strict` |
| `--esp <name>` | `auto`, `marketo`, `liquid`, `handlebars`, `ampscript`, `eloqua`, `mailchimp`, `hubspot`, or `velocity` |
| `--format <name>` | `terminal`, `json`, `html`, `sarif`, or `github` |
| `--output <file>` | Write the report to a file |
| `--config <file>` | Config file path |
| `--fail-on <level>` | `error`, `warning`, `info`, or `none` |
| `--max-warnings <n>` | Fail if warnings exceed n |
| `--brief <file>` | Campaign brief JSON |
| `--now <date>` | Fixed current date for brief and offer checks |
| `--branches` | Also fail on uncovered Liquid, Handlebars, or Velocity-subset branches |
| `--scenario-data <file>` | JSON data for sandboxed Liquid, Handlebars, or Velocity renders |
| `--no-scenarios` | Disable empty, long, and special-character personalisation checks |
| `--compat <mode>` | `critical`, `full`, or `off` |
| `--live` | SSRF-safe live link checks |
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
mail-gauge check examples/clean
mail-gauge check "examples/**/*.html"
mail-gauge check examples/eml/welcome.eml --preset marketing
mail-gauge check examples/brief/october.html --brief examples/brief/october.json --now 2026-10-10 --preset marketing
mail-gauge check examples/branches/liquid.html --scenario-data examples/scenarios/liquid.json
mail-gauge check examples/privacy/eu.html --region eu
```

`--scenario-data` works only when the file contains Liquid, Handlebars, or the documented Velocity subset. A Marketo-only template exits with an error.

Without `--text`, Mail Gauge warns that the plain-text part was not supplied. An `.eml` file supplies HTML, text, subject, and headers.

### rules and explain

```bash
mail-gauge rules
mail-gauge explain html-lang
```

This repository ships 150 rules. `explain` prints the title, summary, rationale, and fix for one rule id.

### init

```bash
mail-gauge init
```

Writes `mail-gauge.config.json` in the current directory. It exits `2` if that file already exists.

### branches, compare, and locale

```bash
mail-gauge branches examples/branches/liquid.html
mail-gauge compare examples/compare/source.html examples/compare/received.eml
mail-gauge locale examples/locale/en.html examples/locale/fr.html examples/locale/ar.html
```

`branches` generates scenarios for Liquid, Handlebars, and the Velocity subset. The sample above reports `4/4 covered` and exits `0`.

`compare` reports rewritten links, missing tags or CSS, leftover tokens, and size growth. The sample comparison exits `1`.

`locale` treats the first file as the source language and checks links, prices, `lang`, `dir`, and untranslated leftovers. The three sample locales print `Locale variants match.`

### Campaign brief

`--brief` checks expected dates, prices, offer codes, links, and required or forbidden text. `--now` fixes the current date.

```bash
mail-gauge check examples/brief/october.html --brief examples/brief/october.json --now 2026-10-10
```

Without a brief, Mail Gauge still flags a weekday that does not match its date, an expired offer, and a copyright year earlier than the current year.

### compliance

```bash
mail-gauge compliance examples/compliance/marketing.html \
  --jurisdiction can-spam \
  --message-type marketing \
  --disclosure "You are receiving this advertisement from Harbor and Pine."
```

`--jurisdiction` is repeatable. `--message-type` is `marketing` or `transactional`. The command prints the coverage matrix, then findings. Manual checklist items are printed and do not by themselves fail the command. A `signal` or `missing` finding exits `1`.

This is not legal advice. A pass is not proof of compliance.

### pack

```bash
mail-gauge pack examples/packs/pharma.html --pack pharma
mail-gauge pack examples/packs/event.html --pack events
mail-gauge pack email.html --pack healthcare --disclosure "Team-approved disclosure"
```

`--pack` is repeatable. The pharma sample prints `Pack checks passed.`

### migrate and ab

```bash
mail-gauge migrate examples/migrate/eloqua.html --from eloqua --to marketo
mail-gauge ab examples/ab/variant-a.html examples/ab/variant-b.html --variable "October tasting box"
```

`migrate` accepts `eloqua`, `marketo`, `hubspot`, `klaviyo`, `sfmc`, and `braze`. It inventories source syntax and exits `1` when leftover source syntax remains. It does not rewrite the file.

`ab` compares two variants. `--variable` is repeatable. The sample exits `1` because a heading changed outside the declared variable.

### reading-order, images-off, size, and inbox

```bash
mail-gauge reading-order examples/clean/welcome.html
mail-gauge images-off examples/clean/welcome.html
mail-gauge size examples/clean/welcome.html
mail-gauge inbox --sender "Harbor and Pine" --subject "Your October tasting box is reserved" --preheader "See the roast notes"
```

Reading order follows document order. It is not a screen reader. `images-off` prints the HTML with images removed. `size` reports byte size and Gmail clipping risk, and exits `1` when clipping risk is present. The clean sample is 3665 bytes and reports no clipping risk. Inbox preview truncation is an approximation.

### catch and health

```bash
mail-gauge catch --port 2525
mail-gauge health examples/clean --history /tmp/mail-gauge-health.json
```

`catch` listens on `127.0.0.1` only and checks messages as they arrive. The default port is `2525`. `health` counts findings across files. `--history` reads and writes a JSON snapshot.

### render

```bash
mail-gauge render examples/clean/welcome.html --client apple-mail --local-mail --output mail-gauge-render
mail-gauge render examples/render/fake.html --client fake-webmail --scheme both --format json --output mail-gauge-render
```

`render` writes `report.html`, or `report.json` when `--format json` is set. The default output directory is `mail-gauge-render`. The default client is `fake-webmail`. `--client` accepts a comma-separated list.

`--local-mail` starts a localhost IMAP and SMTP mailbox, delivers the email into it, and points native adapters at that mailbox. No Google, Microsoft, or Yahoo account is required for that path.

`--send` delivers through SMTP or an ESP API before capture. Without `--local-mail`, set `MAIL_GAUGE_SMTP_HOST`, `MAIL_GAUGE_SMTP_PORT`, and `MAIL_GAUGE_SEED_TO`. Optional SMTP variables are `MAIL_GAUGE_SMTP_USER`, `MAIL_GAUGE_SMTP_PASS`, and `MAIL_GAUGE_SMTP_FROM`. An ESP send uses `MAIL_GAUGE_ESP_URL` and `MAIL_GAUGE_ESP_KEY`.

`--scheme` is `light`, `dark`, or `both`. If the HTML has personalisation tokens, render also captures empty, long, and special-character scenarios. Extra files after the first are treated as language variants. `--baseline` points at a previous screenshot directory.

| Client | Requirement | Status |
| --- | --- | --- |
| `fake-webmail` | Playwright, and `MAIL_GAUGE_FAKE_WEBMAIL_URL` | Used by the local end-to-end test |
| `apple-mail` | macOS, `osascript`, `screencapture`, and `--local-mail` | Not verified on a Mac in the release environment |
| `outlook-desktop` | Windows, Outlook, and your own Microsoft 365 licence | Not verified |
| `android-gmail` | Android emulator or device, `adb`, and `--local-mail` | Not verified. Gmail may still ask for a one-time account confirmation |
| `gmail-web` | Playwright and `MAIL_GAUGE_GMAIL_STATE` | Experimental and unverified |
| `outlook-web` | Playwright and `MAIL_GAUGE_OUTLOOK_STATE` | Experimental and unverified |
| `yahoo-web` | Playwright and `MAIL_GAUGE_YAHOO_STATE` | Experimental and unverified |
| `iphone-mail` | A real device | Unsupported. The adapter is an interface for a later device cloud |

Gmail web, Outlook.com, and Yahoo web need a throwaway test account that you own. Do not use a personal account. Captcha and 2FA are manual. Save a Playwright session only after logging into that throwaway account:

```bash
npx playwright codegen --save-storage=gmail.json https://mail.google.com
```

`--provider litmus` needs `LITMUS_API_KEY`. `--provider email-on-acid` needs `EMAIL_ON_ACID_API_KEY`. Those helpers were tested with mocks only.

On Linux, `render --client apple-mail --local-mail` writes a report whose Apple Mail shot is `unsupported`. That is expected.

### Other review commands

```bash
mail-gauge audience examples/audience/welcome.html --audience examples/audience/recipients.csv
mail-gauge landing examples/brief/october.html --url https://harborpine.example/reserve --brief examples/brief/october.json
mail-gauge simulate examples/clean/welcome.html --client outlook.windows --output /tmp/outlook-approx.html
mail-gauge fix examples/fix/missing-head.html
mail-gauge journey examples/journey/step-1.html examples/journey/step-2.html --journey examples/journey/journey.json
mail-gauge baseline save examples/clean/welcome.html --baseline /tmp/welcome.baseline.json
mail-gauge baseline check examples/clean/welcome.html --baseline /tmp/welcome.baseline.json
mail-gauge signoff examples/clean/welcome.html --reviewer "Ada Reviewer"
```

`audience` reads a CSV or JSON export and omits raw personal data. The sample exits `1`.

`landing` fetches the URL with the same SSRF protections as live link checks. It needs a public `https` URL.

`simulate` rewrites a small set of features that the compatibility snapshot marks unsupported. The output is labelled as an approximation. `--client` is a Can I email client id such as `outlook.windows`.

`fix` prints a diff for doctype, `lang`, charset, viewport, and color-scheme. It overwrites the file only with `--write`. It refuses a result that drops templating or MSO conditionals.

`journey` needs the step files and `--journey`. The sample prints `Journey checks passed.`

`signoff` writes a JSON report with the reviewer, timestamp, content hash, and finding counts.

### Connectors and AI review

```bash
mail-gauge audit-platform marketo --folder 12
mail-gauge audit-platform klaviyo
mail-gauge audit-platform hubspot
mail-gauge ai-review examples/clean/welcome.html
mail-gauge check examples/clean/welcome.html --ai
```

Marketo needs `MARKETO_BASE_URL`, `MARKETO_CLIENT_ID`, and `MARKETO_CLIENT_SECRET`. Klaviyo needs `KLAVIYO_API_KEY`. HubSpot needs `HUBSPOT_TOKEN`. These connectors call read endpoints only. They were tested with mocked APIs, not live accounts.

AI review needs `MAIL_GAUGE_AI_KEY` or `OPENAI_API_KEY`. Optional variables are `MAIL_GAUGE_AI_BASE_URL` and `MAIL_GAUGE_AI_MODEL`. Findings whose quoted evidence is not in the email are dropped. Without a key, the command exits `2`.

### Compatibility data

```bash
mail-gauge compat-info
mail-gauge refresh-compat
```

`compat-info` prints the bundled Can I email snapshot date. The current snapshot date is `2026-09-16 13:05:00 +0000`. `refresh-compat` downloads the latest data and rewrites the snapshot when it changes.

### Authentication

```bash
mail-gauge check message.eml --auth
mail-gauge check email.html --auth --sender-domain harborpine.example
mail-gauge check message.eml --auth --client-ip 203.0.113.10
```

`--auth` verifies DKIM on an `.eml` file and checks SPF, DMARC, BIMI, and alignment. DNS-only checks confirm that records exist. They do not prove alignment.

## Configuration

Mail Gauge looks for `mail-gauge.config.json`, `mail-gauge.config.js`, `mail-gauge.config.mjs`, `.mail-gaugerc.json`, and `.mail-gaugerc`. It also reads `MAIL_GAUGE_CONFIG`, `MAIL_GAUGE_PRESET`, and `MAIL_GAUGE_FAIL_ON`.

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
mail-gauge check examples/clean/welcome.html --config examples/policy/mail-gauge.config.json --preset marketing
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
mail-gauge check email.html --format json
mail-gauge check email.html --format html --output mail-gauge-report.html
mail-gauge check email.html --format sarif --output mail-gauge.sarif
mail-gauge check email.html --format github
```

Exit codes:

- `0`: passed the configured `failOn` threshold
- `1`: findings at or above the threshold, or a review command found a problem
- `2`: usage, config, or I/O error

## GitHub Action and render workflows

```yaml
- uses: actions/checkout@v4
- uses: zwodden/mail-gauge@v0.5.0
  with:
    files: examples/clean/welcome.html
    preset: marketing
```

`zwodden/mail-gauge@v0` follows the 0.x line. The action builds Mail Gauge from the action path, then checks the files in the caller workspace. Inputs are `files`, `preset`, and `fail-on`.

Render workflow templates are examples. They are not enabled by default:

- [`examples/workflows/render-ubuntu.yml`](examples/workflows/render-ubuntu.yml)
- [`examples/workflows/render-macos.yml`](examples/workflows/render-macos.yml)
- [`examples/workflows/render-windows.yml`](examples/workflows/render-windows.yml)
- [`examples/workflows/render-android.yml`](examples/workflows/render-android.yml)

The macOS Apple Mail job stays manual because a trial run on a GitHub-hosted runner hung.

## Playground

The intended public URL is [https://zwodden.github.io/mail-gauge/](https://zwodden.github.io/mail-gauge/). That URL works only after GitHub Pages is enabled: Settings, then Pages, then Source: GitHub Actions. The `Playground Pages` workflow builds `playground/` and deploys that folder.

To run it locally:

```bash
npm run build:playground
npx --yes serve playground
```

The playground checks HTML in the browser and previews it in a sandboxed frame. It does not upload the template. It runs the offline HTML rules only. The report groups findings by category, with severity filters, search, source-line highlighting, desktop and mobile preview, and light and dark preview. Optional subject and preheader fields run those checks. Export PDF, JSON, and HTML stay in the browser.

## MCP and VS Code

The MCP server speaks stdio and exposes `check_email` and `list_rules`.

```bash
npx mail-gauge-mcp
```

From a clone, `mail-gauge mcp` starts the same server. Example client config:

```json
{
  "mcpServers": {
    "mail-gauge": {
      "command": "npx",
      "args": ["mail-gauge-mcp"]
    }
  }
}
```

The VS Code extension is not published to the Visual Studio Marketplace. Install the CLI, then load the unpacked extension:

1. Install Mail Gauge from GitHub.
2. In VS Code, run **Extensions: Install from Location** and choose `editors/vscode`.
3. If the `mail-gauge` binary is not on `PATH`, set `MAIL_GAUGE_CLI` to its path.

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
- `render --send` delivers the email through your SMTP server or ESP API
- `render --provider` sends the HTML to Litmus or Email on Acid with your API key
- experimental webmail adapters open Gmail, Outlook.com, or Yahoo with a saved session

The playground, the localhost catcher, and `--local-mail` stay on the machine. Credentials belong in environment variables, not in the repository.

## Limitations

- Client simulation, inbox truncation, reading order, and the byte-difference score are approximations.
- `--browser` is not Outlook desktop rendering.
- Self-hosted screenshots need the matching machine, session, or device. Mail Gauge does not operate a client farm.
- Gmail web, Outlook.com, and Yahoo web are experimental and unverified.
- Litmus and Email on Acid helpers were mock-tested only.
- Compliance and pack output are signals and checklists, not legal advice.
- Audience rendering substitutes simple merge fields. It does not execute every ESP language.
- Platform connectors were not tested against live accounts.
- A clean report does not prove inbox placement or sender reputation.

## Troubleshooting

**`mail-gauge` is not found.** Use `npx mail-gauge` after a local install, or `node dist/cli.js` from a clone.

**Playwright or Chromium is missing.** `--browser` and webmail rendering need Playwright and Chromium. Install them next to Mail Gauge:

```bash
npm install -g playwright
npx playwright install chromium
```

**`render` says a client is unsupported.** Check the OS requirement in the render table. `fake-webmail` also needs `MAIL_GAUGE_FAKE_WEBMAIL_URL`.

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
