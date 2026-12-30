# browser-overlap

**Overlapping text in a browser engine**

- Category: browser
- Default severity: warning

Optional browser checks flag visible text boxes that overlap.

## Why it matters

Overlapping text is unreadable even when the HTML looks valid.

## Suggested fix

Remove absolute positioning or fixed heights that collide at the tested widths.

## Limitations

Browser-engine approximation only. Not Outlook desktop.
