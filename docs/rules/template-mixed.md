# template-mixed

**Mixed ESP templating syntax**

- Category: templating
- Default severity: error

One template should not mix Marketo, Mailchimp, AMPscript, Liquid, and similar syntaxes.

## Why it matters

The unused syntax ships as literal text, so recipients see raw merge tags.

## Suggested fix

Keep a single ESP syntax, or compile the template for the destination platform before sending.
