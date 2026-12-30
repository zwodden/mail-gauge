# responsive-image-max-width

**Image missing fluid max-width**

- Category: responsive
- Default severity: warning

Images should be allowed to shrink on small screens.

## Why it matters

A wide image without max-width:100% overflows the viewport.

## Suggested fix

Add style="max-width:100%; height:auto;" and keep width/height attributes for Outlook.
