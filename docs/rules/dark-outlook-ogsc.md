# dark-outlook-ogsc

**No Outlook.com dark-mode selectors**

- Category: dark-mode
- Default severity: info

Outlook.com applies dark mode with [data-ogsc] and [data-ogsb], not prefers-color-scheme.

## Why it matters

A prefers-color-scheme block does not restyle Outlook.com. data-ogsc targets text colour and data-ogsb targets background.

## Suggested fix

Add [data-ogsc] and [data-ogsb] rules if Outlook.com dark mode matters for this audience.

## Limitations

Gmail ignores both prefers-color-scheme and these Outlook.com attributes, and applies its own inversion.
