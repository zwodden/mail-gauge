# browser-tiny-text

**Tiny rendered text**

- Category: browser
- Default severity: warning

Optional browser checks flag rendered text smaller than 12px.

## Why it matters

Computed size can shrink after client CSS even when the source looked larger.

## Suggested fix

Keep body and footer text at 12px or larger at mobile and desktop widths.
