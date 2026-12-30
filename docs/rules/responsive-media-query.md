# responsive-media-query

**No responsive media query**

- Category: responsive
- Default severity: warning

A fixed desktop layout needs a small-screen media query.

## Why it matters

Without one, a 600px table overflows a phone viewport.

## Suggested fix

Add @media only screen and (max-width: 620px) rules that make the container fluid.

## Limitations

Hybrid and fluid layouts that already use width:100% with max-width do not need a media query. Classic Outlook ignores media queries; keep the desktop table layout safe on its own.
