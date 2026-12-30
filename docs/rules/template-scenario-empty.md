# template-scenario-empty

**Empty personalisation scenario**

- Category: templating
- Default severity: error

When profile fields are empty, greetings and links must still make sense.

## Why it matters

"Hi ," and empty hrefs only appear for some recipients, so a single preview misses them.

## Suggested fix

Add fallbacks and avoid using a personalisation field as the only link text or href.
