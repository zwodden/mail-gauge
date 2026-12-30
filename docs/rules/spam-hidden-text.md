# spam-hidden-text

**Large hidden text block**

- Category: spam
- Default severity: warning

A hidden block of real words looks like keyword stuffing. Standard preheader spacers made of &nbsp; and zero-width characters are ignored.

## Why it matters

Filters treat hidden keyword blocks as abuse. Inbox padding such as U+034F, U+200C, U+200D, U+FEFF, &zwnj;, and &nbsp; is normal preview spacing, not hidden copy.

## Suggested fix

Keep hidden text limited to a short preheader. Do not hide paragraphs of real words.

## Limitations

A hidden preheader is ignored when, after removing spacer characters, the remaining copy is short. Substantial real words in a display:none block are still reported.
