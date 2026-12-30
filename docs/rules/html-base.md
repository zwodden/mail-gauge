# html-base

**Base URL tag**

- Category: html
- Default severity: error

<base> changes how every relative URL is resolved and is unsafe in email.

## Why it matters

Clients and security filters treat <base> inconsistently, which can rewrite links.

## Suggested fix

Remove <base> and use absolute https URLs.
