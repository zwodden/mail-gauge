# Changelog

## 0.6.0 — release preparation (not yet published)

- Branded repository, local web checker and categorized campaign review tools.
- Audience safety, campaign journey, approved version and aggregate A/B outcome comparisons.
- New preferred npm package identity and CLI/MCP entry points; existing command names, configuration and machine-readable contracts retained. VS Code accepts the new CLI override and falls back to existing installations. Registry and marketplace publication remain pending.
- Reproducible npm and VSIX package-artifact workflow; no publishing credentials or deployment included.
- Campaign profile, ESP, plain-text and target client selection in the browser; explicit compatibility scope and snapshot date, with empty client selection marked skipped.
- Evidence and coverage manifest in the browser and detailed exports, per-occurrence explanations, limitations and correct fix copying; PDF includes skipped checks and reasons.
- Direct PDF wraps wide source lines within the page and preserves non-ASCII code points as explicit markers; use the printable UTF-8 HTML report for native multilingual text.
- Direct Workspace shortcuts for all ten review tools; MCP stdio accepts standard newline-delimited JSON-RPC and preserves byte-accurate legacy framing with bounded, privacy-safe error handling.

## 0.5.2 — 2026-12-30

- Playground report uses a 0 to 100 score with a letter grade, category bars, grouped rule cards, top fixes, and a passed-checks list
- Source stays in a fixed-height editor so the report is visible after a check
- Inventory tab, PDF, JSON, HTML, and `mail-gauge inventory` list links, UTMs, images, merge tags, and footer signals
- Safe auto-fix download, copy-fix buttons, and an optional local remember checkbox

## 0.5.1 — 2026-12-30

- `spam-hidden-text` ignores standard preheader spacers made of zero-width characters, combining marks, `&zwnj;`, and `&nbsp;`
- Empty `background-image: url()` or `url('')` is one finding, and no longer also raises Outlook VML or compatibility warnings
- `responsive-image-max-width` skips small fixed-size images, logos, and icons, and still flags images that are 480px or wider or `width="100%"`
- `dark-prefers-scheme` is info when the email declares `color-scheme: light` only, and notes that Gmail and Outlook may still invert
- `html-duplicate-id` reports every duplicate occurrence, with the line numbers and count
- New rule `outlook-border-radius`: a rounded CTA without a VML `v:roundrect` fallback
- New rule `img-src-unencoded`: raw spaces or unencoded parentheses in image and link URLs
- `img-display-block` also names `display:inline-block` on images in table cells
- Fewer false positives on typical Marketo, Marketing Cloud, and HubSpot exports: preheader length ignores spacer padding, hidden `aria-hidden` preheaders are not treated as visible text, Marketing Cloud `%%...%%` personalization strings are not relative links, special-character scenarios leave system URL strings intact, and `:root` is allowed in Gmail selector checks
- Playground redesign with grouped findings, filters, source-line highlighting, preview width and colour-scheme toggles, optional subject and preheader, and client-side PDF, JSON, and HTML export

## 0.5.0 — 2026-12-30

## 0.5.0 — 2026-12-30

- `mail-gauge render` sends through the user's SMTP or ESP API and captures screenshots through pluggable adapters
- Bundled localhost IMAP and SMTP mailbox for `mail-gauge render --local-mail`
- Apple Mail, Outlook desktop, and Android Gmail adapters point at that local mailbox instead of a provider account
- Gmail web, Outlook.com, and Yahoo web are experimental and unverified, and need a throwaway test account
- Local fake webmail adapter, with Gmail, Outlook.com, Yahoo, Apple Mail, Outlook desktop, Android Gmail, and an unsupported iPhone Mail interface
- Optional Litmus and Email on Acid helpers, tested with mocks only
- Personalisation, language-file, and light/dark variants
- HTML and JSON render reports with findings and screenshot byte differences
- Example workflow files that are not enabled by default
- Apple Mail capture on hosted macOS runners stayed manual after a trial CI job hung

## 0.4.0 — 2026-12-30

- Platform migration inventory and leftover source-syntax detection
- A/B variant comparison with warnings for undeclared changes
- Reading-order output and images-off preview
- Size budget and Gmail clipping suggestions
- Inbox preview truncation for sender, subject, and preheader
- Localhost SMTP test-send catcher
- Template health history and shared-module finding counts
- Regulatory coverage matrix with automated, configurable, and manual items
- Data-driven industry packs

## 0.3.0 — 2026-12-30

- Audience impact from a local CSV or JSON export, without echoing personal data by default
- Opt-in landing page match for soft 404s and missing offer, price, or date
- Labelled client simulation using the compatibility snapshot
- Safe auto-fix with a dry-run diff, and `--write` required to overwrite
- Journey checks for repeated subjects, wrong-step links, and inconsistent offers
- Regression baseline for structure, links, and an optional visual hash
- Read-only Marketo, Klaviyo, and HubSpot audits with mocked API tests
- Privacy and consent signals with region profiles, labelled as signals rather than legal advice
- Optional AI review with an OpenAI-compatible endpoint and grounded evidence
- MCP server, VS Code diagnostics extension, and QA sign-off report

## 0.2.0 — 2026-12-30

Pre-send QA for marketing operations.

- Campaign brief checks for dates, prices, offer codes, links, and required or forbidden text
- Standalone weekday/date, expired-offer, and copyright-year checks, with `--now` for a fixed date
- Generated branch coverage for Liquid, Handlebars, and the Velocity subset
- Source versus received comparison for rewritten links, stripped markup, leftover tokens, and size growth
- Localisation audit for links, prices, `lang`, `dir`, and untranslated leftovers
- Declarative team policy for approved domains, footer links, UTM patterns, and banned words
- Platform rules for Eloqua, Marketing Cloud, HubSpot, Braze, Klaviyo, Iterable, and Account Engagement, with a support matrix
- Client-side playground that checks HTML locally and previews it in a sandboxed frame

## 0.1.0 — 2026-12-29

First public version of Mail Gauge.

- TypeScript CLI and programmatic API
- 129 rules for HTML, CSS, client compatibility, Outlook, Gmail, dark mode, responsiveness, links, images, accessibility, templating, Marketo markup, plain text, `.eml` headers, tracking, content, spam, security, compliance, authentication, and optional browser layout
- Scenario checks for empty, long, and special-character personalisation
- Terminal, JSON, HTML, SARIF, and GitHub annotation reports
- Directory, glob, and `.eml` input
- Config discovery, inline disable comments, custom rules, and a GitHub Action that builds from the action path
- Passing and failing fixtures for every built-in rule
- Opt-in DKIM, SPF, DMARC, BIMI, and alignment checks, plus offline `Authentication-Results` reporting
- On-demand and scheduled Can I email snapshot refresh, with the data date recorded
- Broader postal-address heuristics, configured known addresses, and ESP address tokens
- Sandboxed Liquid and Handlebars execution from `--scenario-data`, plus a documented Velocity subset
- Optional Playwright layout checks with network blocked by default

Accuracy and safety work before the first public cut:

- Allowed Gmail JSON-LD and Salesforce server-side AMPscript, and stopped treating HubSpot HubL as mixed Liquid
- Stopped requiring media queries for fluid hybrid layouts, and limited Outlook `max-width` checks to containers
- Matched Gmail selector warnings to Google's documented CSS support
- Hardened live link checks against private IPv6, mapped IPv4, redirect hops, and DNS rebinding
- Escaped HTML reports, bounded input size, and kept realistic secrets out of fixtures
