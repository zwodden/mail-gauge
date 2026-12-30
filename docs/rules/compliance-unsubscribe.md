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

This looks for unsubscribe language and known merge tags. It cannot confirm the ESP will inject a working List-Unsubscribe header.
