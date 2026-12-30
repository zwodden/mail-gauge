# auth-spf

**SPF check failed or record missing**

- Category: authentication
- Default severity: warning

With --auth, PreMailCheck checks SPF for the sender domain.

## Why it matters

SPF authorises sending hosts. A missing record or fail result is a deliverability risk.

## Suggested fix

Publish a single SPF TXT record that includes every sending service.

## Limitations

Message SPF needs the connecting IP. DNS-only mode only checks that an SPF record exists.
