# auth-dmarc

**DMARC failed or is missing**

- Category: authentication
- Default severity: error

With --auth, PreMailCheck checks DMARC policy and alignment.

## Why it matters

DMARC tells receivers what to do when SPF and DKIM do not align with the From domain.

## Suggested fix

Publish a DMARC record and align SPF or DKIM with the From domain.

## Limitations

DNS-only mode reports the published policy. Alignment needs a full message and --auth.
