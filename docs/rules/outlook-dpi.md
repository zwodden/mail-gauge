# outlook-dpi

**Missing Outlook 96 DPI setting**

- Category: outlook
- Default severity: info

Classic Outlook can scale images incorrectly unless PixelsPerInch is set to 96.

## Why it matters

Office documents default to a different DPI, which enlarges images and VML in Outlook desktop.

## Suggested fix

Add <!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]--> and xmlns:o on html.
