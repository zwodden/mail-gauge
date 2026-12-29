# dark-prefers-scheme

**No prefers-color-scheme styles**

- Category: dark-mode
- Default severity: warning

Without a dark-mode media query, clients invent their own inversion.

## Why it matters

Automatic inversion often turns logos into unreadable blocks and drops brand colours.

## Suggested fix

Add @media (prefers-color-scheme: dark) rules for background, text, and logo swaps.

## Limitations

Gmail removes prefers-color-scheme queries. Outlook.com uses [data-ogsc] and [data-ogsb] instead. A missing dark-mode query is a warning, not a send blocker.
