# css-unbalanced

**Unbalanced CSS braces**

- Category: css
- Default severity: error

A <style> block with unmatched braces can drop every following rule.

## Why it matters

Clients discard the remainder of a broken stylesheet.

## Suggested fix

Balance every { with a } inside each style block.
