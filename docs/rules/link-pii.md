# link-pii

**Personal data in a URL**

- Category: security
- Default severity: error

Email addresses, phone numbers, and similar values should not sit in query strings.

## Why it matters

URLs leak through logs, referrers, and forwarded messages.

## Suggested fix

Move personal data out of the URL. Use a opaque identifier if the landing page needs one.
