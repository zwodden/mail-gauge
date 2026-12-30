# html-nested-anchor

**Nested links**

- Category: html
- Default severity: error

An anchor inside another anchor is invalid and clicks become unpredictable.

## Why it matters

Clients repair nested links differently, so the wrong URL can open.

## Suggested fix

Keep a single <a> around each clickable region.
