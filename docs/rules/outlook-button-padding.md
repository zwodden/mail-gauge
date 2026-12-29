# outlook-button-padding

**Padded link button without Outlook fallback**

- Category: outlook
- Default severity: warning

Padding on <a> is ignored by classic Outlook, so buttons collapse.

## Why it matters

A bulletproof button needs a padded table cell or VML roundrect for Outlook desktop.

## Suggested fix

Put the padding on a <td>, or add a VML button inside an MSO conditional.
