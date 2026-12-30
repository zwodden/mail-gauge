# plaintext-missing

**Plain-text part not supplied**

- Category: plaintext
- Default severity: warning

A multipart email should include a plain-text alternative.

## Why it matters

Some clients and accessibility tools prefer text, and a missing part is a spam signal.

## Suggested fix

Pass --text with the plain-text body that will be sent.
