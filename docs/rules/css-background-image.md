# css-background-image

**CSS background image**

- Category: css
- Default severity: warning

Background images need a VML fallback for Outlook desktop.

## Why it matters

Classic Outlook ignores CSS background images on most elements.

## Suggested fix

Add a VML v:rect or v:background inside an <!--[if mso]> conditional, and keep a background colour fallback.
