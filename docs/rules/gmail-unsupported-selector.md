# gmail-unsupported-selector

**Selectors Gmail commonly drops**

- Category: gmail
- Default severity: warning

Gmail keeps element, class, ID, and combinator selectors, but drops most attribute selectors and pseudo-classes.

## Why it matters

Google documents that Gmail supports only [class~="value"] among attribute selectors, and only :hover among pseudo-classes (web and Android, not iOS). :is(), :where(), and :not(.a, .b) can discard the entire style block.

## Suggested fix

Inline critical styles. Prefer class selectors. If you use [class~="value"], also reference .value in the stylesheet.

## Limitations

Gmail mobile apps for non-Google accounts ignore <style> blocks entirely. Combinators such as > and + are allowed. :root is allowed because templates use it to declare color-scheme, and Gmail dropping that rule does not remove the rest of the stylesheet. Outlook.com dark-mode hooks [data-ogsc] and [data-ogsb] are ignored here because Gmail drops them without affecting the rest of the email.
