# security-handler

**Inline event handler**

- Category: security
- Default severity: error

onclick and similar attributes are stripped and unsafe.

## Why it matters

Clients remove event handlers, so the interaction never runs, and filters flag them.

## Suggested fix

Remove the handler and link to a page instead.
