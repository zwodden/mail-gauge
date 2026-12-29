# eml-from

**Missing or invalid From header**

- Category: headers
- Default severity: error

A message needs a From header with a mailbox.

## Why it matters

Receivers reject or distrust mail without a usable From address.

## Suggested fix

Set From to a mailbox on the sending domain, for example Harbor and Pine <news@harborpine.example>.
