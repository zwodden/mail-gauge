# dark-prefers-scheme

**No prefers-color-scheme styles**

- Category: dark-mode
- Default severity: warning

Without a dark-mode media query, clients invent their own inversion. A light-only color-scheme is treated as an intentional opt-out.

## Why it matters

Automatic inversion often turns logos into unreadable blocks and drops brand colours.

## Suggested fix

Add @media (prefers-color-scheme: dark) rules for background, text, and logo swaps, or declare color-scheme: light if the email must stay light.

## Limitations

Gmail removes prefers-color-scheme queries. Outlook.com uses [data-ogsc] and [data-ogsb] instead. A light-only declaration is reported as info because Gmail and Outlook may still invert the email. A missing dark-mode query is otherwise a warning, not a send blocker.
