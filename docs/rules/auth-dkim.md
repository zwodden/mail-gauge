# auth-dkim

**DKIM verification failed**

- Category: authentication
- Default severity: error

With --auth, received .eml files are checked for a passing DKIM signature.

## Why it matters

A missing or broken DKIM signature fails DMARC alignment and weakens inbox placement.

## Suggested fix

Sign the message with a DKIM key published for the From domain, and keep the signed headers intact.

## Limitations

DKIM verification needs DNS and is opt-in. Tests inject a resolver and do not use live DNS.
