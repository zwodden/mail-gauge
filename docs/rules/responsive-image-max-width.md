# responsive-image-max-width

**Image missing fluid max-width**

- Category: responsive
- Default severity: warning

Wide images should be allowed to shrink on small screens. Small fixed-size logos and icons are skipped.

## Why it matters

A wide image without max-width:100% overflows the viewport. A 160px logo or a 24px icon already fits a phone.

## Suggested fix

Add style="max-width:100%; height:auto;" to images that are 480px or wider, or that use width="100%". Keep width and height attributes for Outlook.

## Limitations

Images with a fixed width of 300px or less, and logos or icons at that size, are not reported. Images with no width are reported because their intrinsic size may be wide.
