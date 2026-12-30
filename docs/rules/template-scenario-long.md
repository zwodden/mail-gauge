# template-scenario-long

**Long personalisation scenario**

- Category: templating
- Default severity: warning

A long name or company value can overflow a nowrap or fixed-width cell.

## Why it matters

Previewing only a short sample name hides overflow that real data will cause.

## Suggested fix

Avoid white-space:nowrap on personalised text, and let cells grow or wrap.
