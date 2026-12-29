# marketo-variable

**Marketo template variable is incomplete**

- Category: marketo
- Default severity: warning

Local variables are declared with meta.mktoString and similar classes, then referenced as ${id}.

## Why it matters

Adobe documents required id and mktoName attributes, and extra required fields such as values for lists and default for numbers.

## Suggested fix

Declare the variable in <head> and reference it as ${id}.
