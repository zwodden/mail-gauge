# platform-iterable-unsubscribe

**Iterable unsubscribe merge tag**

- Category: platform
- Default severity: warning

Iterable marketing emails need {{unsubscribeUrl}}, {{unsubscribeMessageTypeUrl}}, or {{hostedUnsubscribeUrl}} unless the project auto-appends the unsubscribe block.

## Why it matters

Iterable documents these merge tags for marketing-channel unsubscribe links.

## Suggested fix

Add <a href="{{unsubscribeUrl}}">Unsubscribe</a>.

## Limitations

Source: Iterable Support, Handlebars Reference: Built-In Merge Tags. Auto-append can satisfy this outside the HTML.
