# marketo-container

**Invalid Marketo container**

- Category: marketo
- Default severity: error

A template may have one mktoContainer, on table, tbody, thead, tfoot, or td, and it may contain only modules.

## Why it matters

Adobe documents that more than one container, a container on the wrong element, or non-module content makes the container invalid.

## Suggested fix

Keep a single mktoContainer and place only mktoModule children inside it.
