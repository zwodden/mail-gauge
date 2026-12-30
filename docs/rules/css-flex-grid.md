# css-flex-grid

**Flexbox or grid layout**

- Category: css
- Default severity: warning

display:flex and display:grid fail in Outlook desktop and several webmail clients.

## Why it matters

The Word rendering engine used by classic Outlook does not implement flex or grid.

## Suggested fix

Build the layout with tables. Use flex or grid only as progressive enhancement inside a media query you have tested.
