# marketo-element-id

**Marketo editable element missing a valid id**

- Category: marketo
- Default severity: error

mktoText, mktEditable, mktoImg, mktoSnippet, and mktoVideo need a unique id of letters, numbers, dash, or underscore.

## Why it matters

Adobe documents that these class values are case-sensitive and that the id is required and must be unique.

## Suggested fix

Add a unique id such as id="heroText" using only letters, numbers, dash, and underscore.
