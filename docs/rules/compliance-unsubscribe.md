# compliance-unsubscribe

**Missing unsubscribe path**

- Category: compliance
- Default severity: warning

Marketing email needs a visible unsubscribe or preference link.

## Why it matters

Mailbox providers and anti-spam law expect a working opt-out in commercial mail.

## Suggested fix

Add the ESP unsubscribe merge tag and visible unsubscribe text in the footer.

## Limitations

This detects likely unsubscribe destinations and known ESP link tags. It cannot confirm visibility in every client, reply-based opt-outs, ESP-injected footers, or whether a destination actually honors requests.
