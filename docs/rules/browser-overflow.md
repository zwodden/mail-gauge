# browser-overflow

**Horizontal overflow in a browser engine**

- Category: browser
- Default severity: warning

Optional Playwright checks look for content wider than a mobile or desktop viewport.

## Why it matters

Overflow causes horizontal scrolling in Apple Mail, Gmail web, and other browser-engine clients.

## Suggested fix

Constrain widths and allow images and tables to shrink.

## Limitations

This approximates browser-engine clients. It is not Outlook desktop rendering. Network access is blocked by default.
