# platform-braze-syntax

**Braze Liquid personalization syntax**

- Category: platform
- Default severity: error

Braze standard attributes use {{${first_name}}}, and custom attributes use {{custom_attribute.${name}}}.

## Why it matters

A bare {{first_name}} is not the documented Braze tag, so the value does not personalize.

## Suggested fix

Use {{${first_name}}} and {{${set_user_to_unsubscribed_url}}} for the unsubscribe URL.

## Limitations

Source: Braze docs, Supported personalization tags.
