# privacy-prefilled-link

**Prefilled personal data in a link**

- Category: privacy
- Default severity: warning

Flags links that put an email address, name, or phone number in the query string. This is a privacy signal, not legal advice.

## Why it matters

Query strings are copied into logs, analytics, and forwarded messages.

## Suggested fix

Remove personal data from the URL, or use a non-identifying token.

## Limitations

The rule looks for common parameter names. It does not classify every identifier.
