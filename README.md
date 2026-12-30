# Mail Gauge

[![CI](https://github.com/zwodden/mail-gauge/actions/workflows/ci.yml/badge.svg)](https://github.com/zwodden/mail-gauge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Mail Gauge is a deep pre-send checker for HTML email templates. It reads the HTML you are about to send and reports client, accessibility, link, image, templating, compliance, and security problems with a rule id, location, explanation, and suggested fix.

It is built for email developers and marketing-operations teams who need more than a CSS support table. Mail Gauge understands several ESP templating languages, re-checks the email under empty, long, and special-character personalisation, compares the HTML with the plain-text part, and prints a coverage manifest of what it did and did not inspect.

No checker catches everything. A pass means the enabled rules found no blocking issues. It does not mean the email will render perfectly, land in the inbox, or satisfy every legal requirement. See [What Mail Gauge does not cover](#what-mail-gauge-does-not-cover).

Maintainer: Dineshkumar Manoharan ([zwodden](https://github.com/zwodden)), Adobe Certified Master Marketo Engage Architect.

Repository: [https://github.com/zwodden/mail-gauge](https://github.com/zwodden/mail-gauge)

## Quick start

Mail Gauge is not published to npm. Install it from GitHub. Node.js 22 or newer is required.

```bash
npm install github:zwodden/mail-gauge#v0.5.0
npx mail-gauge check welcome.html --preset marketing
npx mail-gauge render welcome.html --client apple-mail --local-mail --output mail-gauge-render
npx mail-gauge compliance welcome.html --jurisdiction can-spam --message-type marketing
npx mail-gauge check welcome.html --brief campaign-brief.json
npx mail-gauge pack welcome.html --pack pharma
```

`--local-mail` starts a localhost IMAP and SMTP mailbox. Native clients do not need a Google, Microsoft, or Yahoo account for that path. Outlook desktop still needs your own Microsoft 365 licence.

GitHub Action, after the `v0.5.0` tag exists:

```yaml
- uses: actions/checkout@v4
- uses: zwodden/mail-gauge@v0.5.0
  with:
    files: welcome.html
    preset: marketing
```

`zwodden/mail-gauge@v0` follows the 0.x line.

Playground: after GitHub Pages is enabled, open the published playground URL from the repository Pages settings. Locally, run `npm run build:playground` and serve `playground/`.

MCP:

```bash
npx mail-gauge-mcp
```

VS Code: install Mail Gauge from GitHub, then load the unpacked extension in `editors/vscode`. The extension is not published to the Visual Studio Marketplace.

## Why this exists

Most open-source email linters focus on Can I email CSS support, a short list of HTML hygiene checks, or Gmail clipping. Those checks matter, and Mail Gauge includes them. The failures that still ship are often elsewhere:

- A Marketo token with no fallback becomes `Hello ,` for some recipients.
- Mailchimp `*|FNAME|*` is left in a HubSpot or Liquid template and prints as literal text.
- The HTML has an unsubscribe link, but the plain-text part does not.
- A visible URL and the `href` point at different hosts.
- Outlook desktop ignores `max-width` because the ghost table is missing.
- A staging host or a private IP is still in a button.

Mail Gauge is aimed at those send-time failures.

## Install

Mail Gauge requires Node.js 22 or newer. Node.js 20 is end of life. Mail Gauge is not published to npm. Install it from GitHub:

```bash
npm install github:zwodden/mail-gauge
npx mail-gauge welcome.html --preset marketing
```

From a clone of this repository:

```bash
git clone https://github.com/zwodden/mail-gauge.git
cd mail-gauge
npm install
npm run build
node dist/cli.js examples/clean/welcome.html \
  --text examples/clean/welcome.txt \
  --subject "Your October tasting box is reserved" \
  --preheader "Your October tasting box ships Friday. See the roast notes and delivery window." \
  --preset marketing
```

`npm install` from GitHub runs the `prepare` script, which builds `dist/`. After a future npm release, the same commands will be `npx mail-gauge ...` or `mail-gauge ...`. That release does not exist yet.

The clean sample exits `0`. The broken sample exits `1`:

```bash
node dist/cli.js examples/broken/campaign.html --preset marketing
```

Directories, globs, and `.eml` files are accepted:

```bash
node dist/cli.js examples/clean
node dist/cli.js "examples/**/*.html"
node dist/cli.js examples/eml/welcome.eml --preset marketing
```

### Example output

Clean sample:

```text
examples/clean/welcome.html
  No findings.
  PASS  0 error(s), 0 warning(s), 0 info
```

Broken sample, shortened:

```text
examples/broken/campaign.html
  1:1      warning The <html> element is missing a lang attribute. [html-lang]
  11:3     error   <script> is not allowed in email. [security-script]
  13:5     error   Image is missing an alt attribute. [img-alt]
  1:1      error   Mixed templating syntax detected: marketo, liquid, mailchimp. [template-mixed]
  FAIL  22 error(s), 31 warning(s), 2 info
```

## What it checks

| Category | What Mail Gauge looks for |
| --- | --- |
| HTML | Doctype, `lang`, charset, title, viewport, duplicate ids, unbalanced tags, `dir`, forms, iframes, video, `<base>`, meta refresh, nested links |
| CSS | External stylesheets, `@import`, unbalanced braces, positioning, flex/grid, background images |
| Compatibility | Can I email support for critical features in Outlook desktop, Outlook.com, Gmail, Apple Mail, and Yahoo |
| Outlook | MSO conditionals, VML placement and namespace, div layout, padded buttons, container `max-width` ghost tables, 96 DPI settings |
| Gmail | ~102 KB clipping, near-clip warning, selectors Gmail drops, JSON-LD markup, 16,384-character style limit |
| Dark mode | `color-scheme`, `prefers-color-scheme`, and Outlook.com `[data-ogsc]` / `[data-ogsb]` |
| Responsive | Fixed layouts without a fluid or media-query fallback, `min-width`, fluid images |
| Links | Empty, `javascript:`, http, relative, protocol-relative, private, staging, placeholders, host mismatch, PII in query strings |
| Images | Alt text, absolute https sources, width attributes, risky formats, `display:block` |
| Accessibility | Contrast, presentation tables, generic link text, small type, image-only messages, reading order |
| Templating | Marketo, Velocity, Liquid, Handlebars, AMPscript, Eloqua, Mailchimp, HubSpot; mixed syntax; unbalanced blocks; missing fallbacks; leftover placeholders |
| Marketo | Email 2.0 `mktoText`, `mktoImg`, `mktoSnippet`, `mktoModule`, `mktoContainer`, template variables, and lead-token defaults |
| Scenarios | Empty, long, and special-character personalisation |
| Plain text | Missing or empty text part, leftover HTML, missing URLs, missing unsubscribe |
| Headers | `.eml` `From`, `Reply-To`, `List-Unsubscribe`, and RFC 8058 one-click |
| Tracking | Missing or inconsistent UTMs, tagged unsubscribe links, `utm_medium` |
| Content and spam | Preheader, subject, lorem ipsum, TODO notes, a short spam-phrase list, shorteners, hidden text |
| Security | Scripts, event handlers, leaked-secret patterns, form actions |
| Compliance | Unsubscribe path, international address heuristics, configured addresses, and ESP address tokens |
| Authentication | Offline `Authentication-Results` reporting; opt-in DKIM, SPF, DMARC, BIMI, and alignment |
| Browser | Opt-in Playwright layout checks for overflow, overlap, clipped text, tiny text, tap targets, and dark-mode contrast |

Mail Gauge ships 148 rules. Rule documentation lives in [`docs/rules`](docs/rules/README.md). The default run stays offline and does not launch a browser.

## Campaign brief

Pass `--brief examples/brief/october.json` to check expected dates, prices, offer codes, links, and required or forbidden text. `--now 2026-10-10` fixes the current date so weekday, expiry, and copyright checks are reproducible.

```bash
node dist/cli.js examples/brief/october.html --brief examples/brief/october.json --now 2026-10-10 --preset marketing
```

Without a brief, Mail Gauge still flags a weekday that does not match its date, an offer end date that is already past, and a copyright year earlier than the current year.

## Branch coverage

`mail-gauge branches template.html` generates the scenarios needed to exercise each Liquid, Handlebars, or Velocity-subset branch, renders them, and reports covered and uncovered branches. `--branches` adds uncovered branches to a normal check.

```bash
node dist/cli.js branches examples/branches/liquid.html
```

## Source and received comparison

```bash
node dist/cli.js compare examples/compare/source.html examples/compare/received.eml
```

The comparison reports wrapped or rewritten links, stripped tags and CSS, leftover template tokens, added size, and Gmail clipping risk.

## Localisation audit

```bash
node dist/cli.js locale examples/locale/en.html examples/locale/fr.html examples/locale/ar.html
```

The first file is the source language. The audit reports missing or extra links, differing prices or numbers, a missing `lang`, a wrong `dir`, and source sentences left untranslated.

## Team policy

Put approved domains, required footer links, UTM patterns, and banned words in config. The JSON schema is [`docs/mail-gauge.config.schema.json`](docs/mail-gauge.config.schema.json).

```bash
node dist/cli.js examples/clean/welcome.html --config examples/policy/mail-gauge.config.json --preset marketing
```

## Platform profiles

`--esp` accepts `eloqua`, `ampscript`, `hubspot`, `braze`, `klaviyo`, `iterable`, and `pardot`, as well as the earlier platforms. The support matrix and official sources are in [`docs/platforms.md`](docs/platforms.md).

```bash
node dist/cli.js examples/platforms/braze.html --esp braze
```

## 0.3 review commands

These commands stay off the default check unless noted.

```bash
node dist/cli.js audience examples/audience/welcome.html --audience examples/audience/recipients.csv --preset marketing
node dist/cli.js landing examples/brief/october.html --url https://harborpine.example/reserve --brief examples/brief/october.json
node dist/cli.js simulate examples/clean/welcome.html --client outlook.windows --output /tmp/outlook-approx.html
node dist/cli.js fix examples/fix/missing-head.html
node dist/cli.js journey --journey examples/journey/journey.json
node dist/cli.js baseline save examples/clean/welcome.html --baseline /tmp/welcome.baseline.json
node dist/cli.js baseline check examples/clean/welcome.html --baseline /tmp/welcome.baseline.json
node dist/cli.js examples/privacy/eu.html --region eu
node dist/cli.js signoff examples/clean/welcome.html --reviewer "Ada Reviewer"
```

`fix` prints a diff and does not overwrite unless `--write` is set. `landing` uses the SSRF-safe fetcher and is opt-in. `simulate` is an approximation, not a real client render. Privacy output is a signal, not legal advice.

Platform audits read credentials from the environment and only call read endpoints:

```bash
# MARKETO_BASE_URL, MARKETO_CLIENT_ID, MARKETO_CLIENT_SECRET
node dist/cli.js audit-platform marketo --folder 12
# KLAVIYO_API_KEY
node dist/cli.js audit-platform klaviyo
# HUBSPOT_TOKEN
node dist/cli.js audit-platform hubspot
```

These connectors were tested with mocked APIs, not live accounts.

Optional AI review is off by default. Set `MAIL_GAUGE_AI_KEY` or `OPENAI_API_KEY`, and optionally `MAIL_GAUGE_AI_BASE_URL` for an OpenAI-compatible endpoint:

```bash
node dist/cli.js ai-review examples/clean/welcome.html
```

Findings whose quoted evidence is not in the email are dropped. Email content is treated as untrusted input.

`mail-gauge-mcp` exposes `check_email` and `list_rules` over stdio. The VS Code extension in `editors/vscode` shows the same findings as diagnostics. Neither is published.

## 0.4 review commands

```bash
node dist/cli.js migrate examples/migrate/eloqua.html --from eloqua --to marketo
node dist/cli.js ab examples/ab/variant-a.html examples/ab/variant-b.html --variable "October tasting box"
node dist/cli.js reading-order examples/clean/welcome.html
node dist/cli.js images-off examples/clean/welcome.html
node dist/cli.js size examples/clean/welcome.html
node dist/cli.js inbox --sender "Harbor and Pine" --subject "Your October tasting box is reserved" --preheader "See the roast notes"
node dist/cli.js health examples/clean --history /tmp/mail-gauge-health.json
node dist/cli.js compliance examples/compliance/marketing.html --jurisdiction can-spam --message-type marketing --disclosure "You are receiving this advertisement from Harbor and Pine."
node dist/cli.js pack examples/packs/pharma.html --pack pharma
```

`mail-gauge catch` listens on localhost and checks messages as they arrive. Details are in [`docs/review-04.md`](docs/review-04.md), [`docs/compliance.md`](docs/compliance.md), and [`docs/packs.md`](docs/packs.md). Compliance output is not legal advice, and a pass is not proof of compliance.

## 0.5 rendering

```bash
node dist/cli.js render examples/render/fake.html --client fake-webmail --scheme both --output mail-gauge-render
```

Rendering can start a localhost IMAP and SMTP mailbox with `--local-mail`, deliver the test email into it, and point Apple Mail, Outlook desktop, and Android Gmail at that mailbox. No Google, Microsoft, or Yahoo account is required for that native path. Outlook desktop still needs the user's own Microsoft 365 licence. Gmail web, Outlook.com, and Yahoo web are experimental and unverified. They need a throwaway test account the user owns, never a personal account. iPhone Mail is unsupported without a real device. Litmus and Email on Acid helpers use your API key and were tested with mocks only. See [`docs/render.md`](docs/render.md).

## Playground

`npm run build:playground` writes a browser bundle. Open `playground/index.html` from a static server. The page checks pasted or dropped HTML locally and shows the email in a sandboxed frame with the findings. See [`docs/playground.md`](docs/playground.md).

## Personalisation and scenarios

Pass `--esp marketo` or leave the default `auto` detection. Mail Gauge recognises:

- Marketo tokens such as `{{lead.First Name:default=there}}`, `{{my.token}}`, `{{system.unsubscribeLink}}`, and Email 2.0 template markup
- Velocity such as `#if($lead.FirstName)` and `$lead.FirstName`, which belongs in a Marketo email script token
- Liquid `{% if %}` and `{{ name | default: "there" }}`
- Handlebars `{{#if}}` / `{{/if}}`
- AMPscript `%%[ ]%%`, `%%= =%%`, `%%FirstName%%`, and `<script runat="server" language="ampscript">`
- Mailchimp `*|FNAME|*` and `*|IF:FNAME|*` conditionals
- HubSpot HubL such as `{{ contact.firstname }}`, `{% if %}`, and `{{ unsubscribe_link }}`
- Eloqua field-merge spans and `~~eloqua...~~` URL tokens

HubSpot HubL uses Liquid-like tags. Mail Gauge treats that combination as HubSpot, not as mixed syntax.

When personalisation is present, Mail Gauge renders three scenarios unless you pass `--no-scenarios`:

- **empty**: profile fields are blank, and declared fallbacks are applied
- **long**: a long display name is substituted
- **special**: quotes and ampersands are substituted

These scenarios catch problems a single preview with a tidy sample record will miss.

Pass `--scenario-data variants.json` to execute Liquid or Handlebars with your own data and re-run the checks on each rendered variant. A documented Velocity subset is also available. Rendering is sandboxed: no filesystem access, a time limit, and an output-size limit.

```json
{
  "vip": { "vip": true, "name": "Ada" },
  "empty": { "vip": false, "name": "" }
}
```

## Plain text and `.eml`

Pass `--text message.txt` to cross-check the multipart alternative. Mail Gauge looks for leftover HTML, missing destinations, and a missing unsubscribe path. Without `--text`, it warns that the text part was not supplied.

An `.eml` file supplies the HTML part, the text part, the subject, and headers. Header checks cover `From`, `Reply-To`, `List-Unsubscribe`, and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`. If the file contains `Authentication-Results`, Mail Gauge reports failing DKIM, SPF, or DMARC results without a DNS lookup.

## Authentication

`--auth` turns on email authentication. It uses the `mailauth` library.

- Received `.eml` files: verify DKIM, and check SPF, DMARC, BIMI, and alignment.
- Plain HTML: pass `--sender-domain harborpine.example` for DNS-only SPF, DMARC, and BIMI record checks.
- SPF on a message needs `--client-ip`.

DNS-only checks confirm that records exist. They do not prove alignment. Tests inject a resolver and do not use live DNS.

## Compatibility data

`mail-gauge compat-info` prints the bundled Can I email snapshot date. `mail-gauge refresh-compat` downloads the latest data and rewrites the snapshot when it changes. A weekly GitHub workflow opens a pull request when the upstream data changes. Attribution stays in [NOTICE](NOTICE).

## Browser layout checks

`--browser` runs optional Playwright checks at 375px and 1280px. Network access is blocked by default. `--screenshots <dir>` writes mobile and desktop screenshots. These checks approximate browser-engine clients such as Apple Mail and Gmail web. They are not Outlook desktop rendering. Playwright is an optional peer dependency and is not installed with Mail Gauge. Install it next to Mail Gauge, including after a global install:

```bash
npm install -g github:zwodden/mail-gauge
npm install -g playwright
npx playwright install chromium
mail-gauge welcome.html --browser
```

## Live link checks

Offline checks are the default. `--live` requests public `http` and `https` URLs with:

- DNS resolution that refuses private, local, link-local, unique-local, and metadata addresses, including IPv6
- connections pinned to the addresses that passed that check
- timeouts
- redirect limits, with the same checks on every hop
- no requests to unsubscribe or one-click links

Live checks can still be blocked by the destination server. A skipped unsubscribe URL is not treated as a failure.

## Reports and CI

```bash
node dist/cli.js email.html --format json
node dist/cli.js email.html --format html --output mail-gauge-report.html
node dist/cli.js email.html --format sarif --output mail-gauge.sarif
node dist/cli.js email.html --format github
node dist/cli.js email.html --coverage
```

Exit codes:

- `0` — passed the configured `failOn` threshold
- `1` — findings at or above the threshold
- `2` — usage, config, or I/O error

Default `failOn` is `error`. The `strict` preset fails on warnings.

### GitHub Action

Pin a release tag:

```yaml
- uses: actions/checkout@v4
- uses: zwodden/mail-gauge@v0.5.0
  with:
    files: examples/clean/welcome.html
    preset: marketing
```

The action builds Mail Gauge from the action path, then checks the files in the caller workspace. `zwodden/mail-gauge@v0` follows the 0.x line.

## Configuration

`mail-gauge init` writes `mail-gauge.config.json`. Mail Gauge walks parent directories for `mail-gauge.config.json`, `mail-gauge.config.js`, `mail-gauge.config.mjs`, `.mail-gaugerc.json`, and `.mail-gaugerc`, and also reads `MAIL_GAUGE_CONFIG`, `MAIL_GAUGE_PRESET`, and `MAIL_GAUGE_FAIL_ON`.

```json
{
  "preset": "marketing",
  "esp": "marketo",
  "failOn": "error",
  "scenarios": true,
  "liveLinks": false,
  "compat": "critical",
  "rules": {
    "img-display-block": "off"
  }
}
```

Inline comments can disable a rule for a file, a line, or a range:

```html
<!-- mail-gauge-disable-file tracking-utm-missing -->
<!-- mail-gauge-disable-next-line img-alt -->
<!-- mail-gauge-disable link-empty -->
<a href="#">Placeholder during authoring</a>
<!-- mail-gauge-enable link-empty -->
```

Presets:

- `standard` — default severities
- `marketing` — unsubscribe, postal-address, and `.eml` header checks become errors
- `transactional` — unsubscribe, one-click, and UTM checks are not required
- `strict` — warnings fail the run, and info findings become warnings

Custom rules can be added from a JavaScript config. See [`examples/custom-rule/mail-gauge.config.mjs`](examples/custom-rule/mail-gauge.config.mjs) and [CONTRIBUTING.md](CONTRIBUTING.md).

## Programmatic API

```ts
import { checkHtml, defineRule } from "mail-gauge";

const result = await checkHtml(html, {
  file: "welcome.html",
  text: plainText,
  subject: "Your October tasting box is reserved",
  preset: "marketing",
  esp: "marketo",
  customRules: [
    defineRule(
      {
        id: "custom-brand",
        category: "content",
        severity: "warning",
        title: "Brand mention",
        summary: "Local check",
        rationale: "Project-specific copy rule.",
        fix: "Mention the brand.",
      },
      (ctx) => (ctx.source.includes("Harbor and Pine") ? [] : [{ message: "Brand missing." }]),
    ),
  ],
});

if (!result.summary.passed) {
  console.log(result.findings);
}
```

Until the package is on npm, import from the GitHub install or from `./dist/index.js` in a clone.

## What Mail Gauge does not cover

- A hosted client farm. Self-hosted screenshots need your accounts, sessions, and devices.
- Inbox placement, spam-folder delivery, or sender reputation
- BIMI, DKIM, SPF, and DMARC unless `--auth` is set
- Outlook desktop rendering, even when `--browser` is set
- Every proprietary ESP function at send time
- Whether alt text accurately describes the image
- Legal review beyond basic unsubscribe and address signals
- AMP for Email runtime behaviour
- Clients outside the configured client list

Compatibility data is a snapshot. Client behaviour changes. Test the final tracked HTML in the clients your audience actually uses.

## Compatibility data

Mail Gauge bundles a reduced snapshot of [Can I email](https://www.caniemail.com/) data by Rémi Parmentier and contributors, used under the MIT license. See [NOTICE](NOTICE). The snapshot keeps the latest tested result per client platform. Can I email remains the authoritative source.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), and [SECURITY.md](SECURITY.md). Sample templates in this repository use fictional brands and `example` domains.

## License

MIT © 2026 Dineshkumar Manoharan
