# css-import

**CSS @import**

- Category: css
- Default severity: error

@import is blocked or ignored in email clients.

## Why it matters

Imported fonts and styles silently disappear, including in Apple Mail in some configurations.

## Suggested fix

Remove @import. Use a hosted font link only as progressive enhancement, with a safe fallback stack.
