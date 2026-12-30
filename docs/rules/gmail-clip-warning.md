# gmail-clip-warning

**Approaching Gmail clipping threshold**

- Category: gmail
- Default severity: warning

HTML above about 90 KB leaves little room for tracking URL rewrites.

## Why it matters

ESPs lengthen every link at send time, which can push a 95 KB template over the clip point.

## Suggested fix

Aim for well under 90 KB of HTML before tracking is applied.
