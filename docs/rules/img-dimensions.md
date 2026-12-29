# img-dimensions

**Image missing width or height**

- Category: images
- Default severity: warning

Classic Outlook uses the width attribute when CSS width is ignored.

## Why it matters

Without a width attribute, Outlook can render the image at its intrinsic size and break the layout.

## Suggested fix

Set a width attribute that matches the displayed size. Height is recommended, and height:auto is fine in CSS.

## Limitations

A missing height attribute alone is not reported when width is present.
