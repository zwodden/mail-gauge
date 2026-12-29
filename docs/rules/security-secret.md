# security-secret

**Possible leaked secret**

- Category: security
- Default severity: error

API keys, tokens, and private keys must never appear in an email template.

## Why it matters

Templates are copied, previewed, and forwarded. A secret in HTML is a leak.

## Suggested fix

Remove the secret, rotate it, and load credentials from the ESP or a secret store.

## Limitations

Detection is pattern-based. A value that does not match a known shape can still be sensitive.
