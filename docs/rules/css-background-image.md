# css-background-image

**CSS background image**

- Category: css
- Default severity: warning

Background images need a VML fallback for Outlook desktop. An empty url() is reported separately and should be removed.

## Why it matters

Classic Outlook ignores CSS background images on most elements. Marketo, Marketing Cloud, and HubSpot exports often leave background-image:url('') behind when no image is set.

## Suggested fix

Remove an empty background-image declaration. For a real image, add a VML v:rect or v:background inside an <!--[if mso]> conditional, and keep a background colour fallback.
