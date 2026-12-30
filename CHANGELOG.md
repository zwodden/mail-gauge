# Changelog

## Unreleased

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
