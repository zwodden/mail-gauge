# auth-dkim

**DKIM verification failed**

- Category: authentication
- Default severity: error

With --auth, received .eml files are checked for a passing DKIM signature.

## Why it matters

DKIM helps authenticate the message. DMARC can also pass through aligned SPF.

## Suggested fix

Sign the message with a DKIM key published for the From domain, and keep the signed headers intact.

## Limitations

DKIM verification needs DNS and is opt-in. Tests inject a resolver and do not use live DNS.
