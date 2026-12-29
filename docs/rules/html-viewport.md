# html-viewport

**Missing viewport meta**

- Category: html
- Default severity: warning

Mobile clients need a viewport declaration for predictable scaling.

## Why it matters

Without width=device-width, some mobile clients shrink or overflow the layout.

## Suggested fix

Add <meta name="viewport" content="width=device-width, initial-scale=1">.
