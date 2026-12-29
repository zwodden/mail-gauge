# template-unquoted

**Unquoted merge tag in an attribute**

- Category: templating
- Default severity: error

A merge tag in an attribute must be quoted.

## Why it matters

An empty or spaced value can break out of the attribute and destroy the tag.

## Suggested fix

Quote the attribute: href="{{url}}".
