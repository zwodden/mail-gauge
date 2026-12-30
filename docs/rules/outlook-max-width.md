# outlook-max-width

**max-width without Outlook ghost table**

- Category: outlook
- Default severity: warning

Classic Outlook ignores max-width, so a fluid container can stretch full width.

## Why it matters

A 600px ghost table inside <!--[if mso]> keeps the layout constrained.

## Suggested fix

Wrap the container in an MSO conditional table with an explicit width.
