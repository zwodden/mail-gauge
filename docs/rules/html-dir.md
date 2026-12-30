# html-dir

**RTL text without dir**

- Category: html
- Default severity: warning

Right-to-left text needs dir="rtl" on html or a wrapping element.

## Why it matters

Without dir, punctuation and mixed LTR/RTL strings render in the wrong order.

## Suggested fix

Set dir="rtl" on <html> or on the element that contains the RTL copy.
