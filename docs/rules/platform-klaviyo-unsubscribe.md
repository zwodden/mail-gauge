# platform-klaviyo-unsubscribe

**Klaviyo unsubscribe tag**

- Category: platform
- Default severity: error

Klaviyo href values must use {% unsubscribe_link %}, not {% unsubscribe %}.

## Why it matters

Klaviyo documents that {% unsubscribe %} renders a full link, so placing it in href breaks the URL.

## Suggested fix

Use <a href="{% unsubscribe_link %}">Unsubscribe</a>.

## Limitations

Source: Klaviyo Help Center, How to add an unsubscribe link to Klaviyo emails.
