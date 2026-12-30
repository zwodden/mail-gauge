# img-relative

**Relative image URL**

- Category: images
- Default severity: error

Images must use absolute URLs.

## Why it matters

Email clients cannot resolve /images/logo.png.

## Suggested fix

Host the image and use an https URL, or cid: for embedded MIME parts.
