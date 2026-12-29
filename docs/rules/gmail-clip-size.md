# gmail-clip-size

**Gmail clipping threshold exceeded**

- Category: gmail
- Default severity: error

Gmail clips HTML larger than about 102 KB and hides the rest behind View entire message.

## Why it matters

The clipped remainder often contains the footer, unsubscribe link, and tracking pixel.

## Suggested fix

Reduce HTML size: shorten CSS, remove unused markup, and avoid base64 images. Leave headroom for click-tracking rewrites.

## Limitations

The 102 KB figure is observed Gmail behaviour, not a published specification. Size is measured on the HTML source only.
