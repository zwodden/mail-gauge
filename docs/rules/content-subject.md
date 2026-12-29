# content-subject

**Subject line checks**

- Category: content
- Default severity: warning

When a subject is supplied, it should be present and a reasonable length.

## Why it matters

Empty or very long subjects are truncated and look unfinished.

## Suggested fix

Provide --subject and keep it near 30 to 60 characters.

## Limitations

If no subject is supplied, this rule only records that subject checks were skipped.
