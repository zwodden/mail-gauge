# outlook-vml-namespace

**VML namespace missing**

- Category: outlook
- Default severity: error

VML requires xmlns:v="urn:schemas-microsoft-com:vml".

## Why it matters

Without the namespace, Outlook treats v:rect as an unknown HTML tag.

## Suggested fix

Add xmlns:v="urn:schemas-microsoft-com:vml" on <html> or on each VML element.
