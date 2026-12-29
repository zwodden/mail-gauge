# responsive-fixed-width

**Fixed width wider than a phone**

- Category: responsive
- Default severity: warning

Elements wider than 480px need a fluid fallback.

## Why it matters

A hard 600px width causes horizontal scrolling on mobile if nothing overrides it.

## Suggested fix

Pair the fixed width with max-width:100% and a media query that sets width:100%.
