# a11y-reading-order

**Reading order may not match visual order**

- Category: a11y
- Default severity: warning

Absolute positioning, flex order, or CSS floats can scramble reading order.

## Why it matters

Screen readers follow source order, not the visual layout.

## Suggested fix

Keep source order aligned with the intended reading order, and use tables rather than floats for columns.
