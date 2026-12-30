# a11y-presentation-table

**Layout table missing presentation role**

- Category: a11y
- Default severity: warning

Tables used for layout should be marked role="presentation".

## Why it matters

Screen readers otherwise announce layout tables as data tables.

## Suggested fix

Add role="presentation" to layout tables. Use th and a caption for real data tables.
