# eml-list-unsubscribe

**Missing List-Unsubscribe header**

- Category: headers
- Default severity: warning

Marketing messages should include List-Unsubscribe.

## Why it matters

Mailbox providers use List-Unsubscribe, together with a visible footer link, for one-click opt-out.

## Suggested fix

Add List-Unsubscribe with an https URL, and optionally a mailto URI.

## Limitations

HTML-only checks cannot see MIME headers. This rule runs only for .eml input.
