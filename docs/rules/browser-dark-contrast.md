# browser-dark-contrast

**Dark-mode contrast in a browser engine**

- Category: browser
- Default severity: warning

Optional browser checks recompute contrast under prefers-color-scheme: dark.

## Why it matters

A light-mode pass can still fail after a browser client applies dark colours.

## Suggested fix

Set dark-mode colours that keep text at 4.5:1 against the dark background.

## Limitations

Gmail and Outlook apply their own dark-mode transforms. This is a Chromium approximation.
