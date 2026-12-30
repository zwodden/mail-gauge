# html-role-note

**ARIA usage note**

- Category: a11y
- Default severity: info

Reports aria-hidden on visible content that still contains text.

## Why it matters

aria-hidden removes content from assistive tech even when it remains visible.

## Suggested fix

Use aria-hidden only on decorative elements with no readable text.
