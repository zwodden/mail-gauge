# gmail-jsonld

**Invalid Gmail JSON-LD markup**

- Category: gmail
- Default severity: warning

Gmail markup in JSON-LD must parse and declare a schema.org @context.

## Why it matters

Gmail ignores markup that is not valid JSON-LD with a schema.org context.

## Suggested fix

Use <script type="application/ld+json"> with valid JSON and "@context": "https://schema.org".
