# template-fallback

**Personalisation without a fallback**

- Category: templating
- Default severity: warning

Name and profile fields are often empty.

## Why it matters

Without a default, the email can render "Hi ," or a blank button label.

## Suggested fix

Add a fallback, for example {{lead.First Name:default=there}} or {{ first_name | default: "there" }}.
