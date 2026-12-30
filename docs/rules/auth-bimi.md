# auth-bimi

**BIMI record missing or not usable**

- Category: authentication
- Default severity: info

With --auth, PreMailCheck reports BIMI record status.

## Why it matters

BIMI can show a brand logo, but only after DMARC enforcement.

## Suggested fix

Publish a BIMI record with an SVG logo, and enforce DMARC if BIMI matters for this domain.

## Limitations

BIMI is optional. A missing record is informational.
