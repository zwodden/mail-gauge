# template-scenario-escape

**Special-character personalisation scenario**

- Category: templating
- Default severity: warning

If a field is not HTML-escaped, quotes and angle brackets can break the markup.

## Why it matters

Names and company fields regularly contain &, quotes, and occasionally pasted HTML.

## Suggested fix

Confirm the ESP escapes HTML in body fields, and never place raw fields inside unquoted attributes or JavaScript.

## Limitations

PreMailCheck simulates an unescaped substitution. Most ESPs escape body fields; URL fields and custom code may not.
