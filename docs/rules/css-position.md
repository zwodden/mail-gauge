# css-position

**Absolute or fixed positioning**

- Category: css
- Default severity: warning

position:absolute, fixed, and sticky are ignored or clipped in several clients.

## Why it matters

Outlook desktop and Gmail do not support these positioning modes reliably.

## Suggested fix

Use table layout for placement. Reserve positioning for clients that you have tested.
