# compliance-address

**Missing physical address signal**

- Category: compliance
- Default severity: warning

Commercial email usually needs a physical postal address.

## Why it matters

CAN-SPAM and similar rules require a valid postal address in marketing mail.

## Suggested fix

Add the organisation's postal address in the footer.

## Limitations

This is a heuristic for street, postal-code, PO box, known configured addresses, and ESP address tokens. It is not a legal determination and will miss some valid international formats.
