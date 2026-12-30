# outlook-border-radius

**Rounded button without an Outlook fallback**

- Category: outlook
- Default severity: warning

Classic Outlook ignores border-radius, so a rounded CTA renders as a square.

## Why it matters

Word-based Outlook desktop does not paint CSS border-radius. A button that looks rounded in Apple Mail becomes a square block in Outlook unless a VML roundrect or another Outlook fallback is present.

## Suggested fix

Use a bulletproof button: keep the rounded CSS for modern clients, and add a VML v:roundrect inside an <!--[if mso]> conditional for Outlook desktop.

## Limitations

Only CTA or button-like links and cells are reported. A rounded card or image is not treated as a button. If the email already contains v:roundrect, the rule assumes an Outlook fallback is present.
