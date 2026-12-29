# template-unbalanced

**Unbalanced template blocks**

- Category: templating
- Default severity: error

If, for, and script delimiters must be closed.

## Why it matters

An unclosed block can dump the rest of the email as raw code or drop content.

## Suggested fix

Close every {{, }}, {% if %}, Handlebars helper, AMPscript block, and Velocity #if.
