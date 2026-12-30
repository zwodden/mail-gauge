# html-role-note

**ARIA usage note**

- Category: a11y
- Default severity: info

Reports aria-hidden on visible content that still contains text. Hidden preheaders are ignored.

## Why it matters

aria-hidden removes content from assistive tech even when it remains visible.

## Suggested fix

Use aria-hidden only on decorative elements with no readable text.

## Limitations

A preheader that is already hidden with display:none, max-height:0, or mso-hide is not reported.
