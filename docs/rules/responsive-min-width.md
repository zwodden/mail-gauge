# responsive-min-width

**min-width wider than a phone**

- Category: responsive
- Default severity: warning

A min-width above 480px forces horizontal scrolling on small screens.

## Why it matters

Unlike width, min-width cannot shrink unless a later rule overrides it.

## Suggested fix

Remove the large min-width or override it inside a max-width media query.
