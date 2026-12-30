# outlook-vml-outside-mso

**VML outside an MSO conditional**

- Category: outlook
- Default severity: error

VML must be wrapped so non-Outlook clients never see it.

## Why it matters

Other clients ignore or mishandle v: elements, and the markup still counts toward Gmail clipping.

## Suggested fix

Wrap VML in <!--[if mso]> ... <![endif]-->.
