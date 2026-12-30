# auth-alignment

**DMARC alignment missing**

- Category: authentication
- Default severity: warning

With --auth on a received message, SPF or DKIM must align with the From domain.

## Why it matters

Unaligned authentication does not satisfy DMARC.

## Suggested fix

Use a DKIM d= domain that aligns with From, or an aligned SPF domain.
