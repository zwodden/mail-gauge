# css-external-stylesheet

**External stylesheet**

- Category: css
- Default severity: error

Linked stylesheets are ignored by most email clients.

## Why it matters

Gmail and Outlook do not load <link rel="stylesheet">, so those rules never apply.

## Suggested fix

Move the CSS into a <style> block and inline critical rules.
