# Architecture

PreMailCheck is a TypeScript library with a CLI.

1. Input may be HTML, a directory, a glob, stdin, or an `.eml` file. EML parsing extracts the HTML part, text part, subject, and headers.
2. The source HTML is scanned for ESP templating and MSO conditionals, including nested Outlook conditionals.
3. Template tokens are masked so the HTML parser can read the document without treating merge tags as markup.
4. Outlook-only conditional blocks are masked for the general DOM pass and inspected separately.
5. CSS is applied with a cascade that understands the selectors emails commonly use: elements, classes, ids, compounds, attributes, and descendant, child, and sibling combinators.
6. Each enabled rule receives the parsed document, CSS, template scan, optional subject, preheader, plain text, and `.eml` headers.
7. Inline `mail-gauge-disable` comments can suppress a rule for a file, the next line, or a range.
8. When personalisation is present, scenario rules substitute empty, long, and special-character values.
9. Findings are sorted and rendered as terminal, JSON, HTML, SARIF, or GitHub annotations.
10. The coverage manifest records which rules ran, which inputs were present, and what the tool does not cover.

Live link checks are a separate Node-only module. They are off unless `--live` is set. Each request resolves DNS, refuses private addresses, and connects to the checked address so a later lookup cannot rebind to a private host.

Authentication checks are off unless `--auth` is set. `mailauth` verifies DKIM and evaluates SPF, DMARC, and BIMI. Tests inject a DNS resolver. `Authentication-Results` on an `.eml` file is reported without DNS.

`--scenario-data` renders Liquid, Handlebars, or the documented Velocity subset with no filesystem access, then re-runs the checker on each variant.

`--browser` launches optional Playwright checks. Network requests are aborted unless a future flag allows them. The result approximates browser-engine clients, not Outlook desktop.

Compatibility checks use a reduced Can I email snapshot in `src/data/caniemail.json`. `mail-gauge refresh-compat` and the scheduled workflow update that snapshot.

`--brief` compares the email with a campaign brief. `--now` fixes the date used by weekday, expiry, and copyright checks. `mail-gauge branches` generates scenarios for conditional branches. `mail-gauge compare` diffs source HTML against a received message. `mail-gauge locale` compares language variants. Team policy lives in config and is described by `docs/mail-gauge.config.schema.json`.

The playground bundle is built from `src/playground.ts` and runs the offline checker in the browser. Live links, DNS authentication, and Playwright checks stay in the Node CLI.
