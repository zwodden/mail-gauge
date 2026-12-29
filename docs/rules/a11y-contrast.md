# a11y-contrast

**Insufficient colour contrast**

- Category: a11y
- Default severity: warning

Text must meet WCAG AA contrast against its background.

## Why it matters

Low contrast fails readers with low vision and fails in many dark-mode inversions.

## Suggested fix

Darken the text or lighten the background until the ratio is at least 4.5:1, or 3:1 for large text.

## Limitations

Contrast is estimated from inline styles, simple class selectors, and bgcolor. Text over photos, gradients, and client dark-mode inversion is not simulated.
