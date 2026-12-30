# img-display-block

**Image not set to display:block**

- Category: images
- Default severity: info

Inline images, including display:inline-block, can leave a gap underneath in several clients.

## Why it matters

The gap appears as a mysterious white strip under logos and heroes. display:inline-block on an image inside a table cell still leaves that gap in Outlook and several webmail clients.

## Suggested fix

Add style="display:block;" to images.
