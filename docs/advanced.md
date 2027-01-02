# Advanced review commands

## Audience impact

`mail-gauge audience email.html --audience recipients.csv` renders each row locally and reports the share of recipients affected by each issue. Reports omit raw personal data. The renderer substitutes `{{ field }}` and `lead.Field` / `contact.Field` values. It does not execute a full ESP language. Audience size is capped at 500 rows.

## Landing page match

`mail-gauge landing email.html --url https://example.com/offer` fetches the page with the same SSRF protections as live link checks. It flags soft 404 copy and checks whether prices, offer codes, and dates from the email or brief appear on the page. A matching page is not proof that checkout works.

## Client simulation

`mail-gauge simulate email.html --client outlook.windows` removes or rewrites a small set of features that the compatibility snapshot marks unsupported, then labels the output as an approximation. It is not Outlook, Gmail, or Apple Mail rendering.

## Safe auto-fix

`mail-gauge fix email.html` prints a diff for doctype, `lang`, charset, viewport, and color-scheme. It writes the file only with `--write`. It refuses a result that drops templating or MSO conditionals.

## Journey checks

`mail-gauge journey --journey journey.json` reviews a series for repeated subjects, links that belong to another step, missing step links, and inconsistent offer codes.

## Regression guard

`mail-gauge baseline save` writes content, structure, and link hashes. `baseline check` flags structural or link changes. `--browser` adds an optional visual hash from the Playwright layout run.

## Platform connectors

`audit-platform` reads Marketo, Klaviyo, or HubSpot with credentials from environment variables and GET requests only. Tests use mocked APIs. The connectors were not tested against live accounts.

## Privacy signals

`--region eu|uk|us|ca` enables tracking-pixel and prefilled-link signals. The output says it is not legal advice.

## AI review

`ai-review` is off unless you call it or pass `--ai`. It needs your own key. Findings whose evidence quote is absent from the email are discarded. The email is untrusted input.

## Integrations

- `premailcheck-mcp` (legacy: `mail-gauge-mcp`) serves `check_email` and `list_rules` on newline-delimited UTF-8 JSON-RPC stdio, retaining the previous Content-Length framing for existing clients. Protocol version 2024-11-05; newer protocol revisions have not been implemented.
- `editors/vscode` shows CLI findings as diagnostics.
- `mail-gauge signoff email.html --reviewer "Name"` writes reviewer, timestamp, and content hash.

None of these integrations are published.
