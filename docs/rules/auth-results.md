# auth-results

**Authentication-Results reports a failure**

- Category: authentication
- Default severity: warning

When an .eml includes Authentication-Results, PreMailCheck reports failing DKIM, SPF, or DMARC results.

## Why it matters

A received message can already say that authentication failed. That is useful even when DNS checks are off.

## Suggested fix

Inspect the Authentication-Results header and repair the failing mechanism.

## Limitations

This reads the header only. It does not re-verify the signature. DNS checks stay off unless --auth is set.
