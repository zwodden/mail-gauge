# content-preheader-padding

**Preheader has no inbox padding**

- Category: content
- Default severity: info

Without trailing whitespace characters, inbox previews can leak the first body words after a short preheader.

## Why it matters

A common pattern is to follow the preheader with repeated &nbsp;&zwnj; or similar hidden padding.

## Suggested fix

Pad the hidden preheader so the inbox preview does not continue into body copy.
