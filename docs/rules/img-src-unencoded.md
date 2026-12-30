# img-src-unencoded

**Unencoded characters in an image or link URL**

- Category: links
- Default severity: warning

Image and link URLs must percent-encode spaces and characters such as parentheses.

## Why it matters

A raw space or parenthesis can truncate the URL, break tracking rewrites, or make the asset fail to load. ESP asset names often contain spaces or parentheses.

## Suggested fix

Percent-encode the URL. A space becomes %20, ( becomes %28, and ) becomes %29.
