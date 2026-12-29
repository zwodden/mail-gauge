# marketo-module

**Invalid Marketo module**

- Category: marketo
- Default severity: error

mktoModule belongs on a tr inside a table-like container, or on a table inside a td container.

## Why it matters

Adobe documents the allowed module elements and that modules can only live in a container.

## Suggested fix

Place <tr class="mktoModule"> inside a table container, or <table class="mktoModule"> inside a td container, with id and mktoName.
