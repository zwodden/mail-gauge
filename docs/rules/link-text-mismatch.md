# link-text-mismatch

**Link text does not match href**

- Category: security
- Default severity: error

If the visible text is a URL, it should match the destination host.

## Why it matters

A mismatch is a classic phishing pattern and a trust failure even when accidental.

## Suggested fix

Make the visible URL and the href point at the same host, or use descriptive non-URL text.
