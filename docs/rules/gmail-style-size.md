# gmail-style-size

**Gmail style block size**

- Category: gmail
- Default severity: warning

Gmail discards a style block that pushes combined CSS past 16,384 characters.

## Why it matters

Google documents a 16,384-character limit for the combined contents of style blocks.

## Suggested fix

Shorten embedded CSS and inline the rules that must survive.
