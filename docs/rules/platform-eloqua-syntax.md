# platform-eloqua-syntax

**Eloqua field merge syntax**

- Category: platform
- Default severity: error

Eloqua field merges in HTML use a span with class eloquaemail, and URL merges use the documented tilde syntax.

## Why it matters

A broken field merge prints the merge name or drops the value.

## Suggested fix

Use <span class="eloquaemail">FieldName</span> in HTML, or ~~eloqua..type--emailfield..syntax--[FieldName]~~ in a URL.

## Limitations

Source: Oracle Eloqua Help, Adding field merges to emails.
