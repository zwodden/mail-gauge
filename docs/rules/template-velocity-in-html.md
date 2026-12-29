# template-velocity-in-html

**Velocity script in email HTML**

- Category: templating
- Default severity: warning

Marketo Velocity belongs in an email script token, not in the email HTML.

## Why it matters

Raw #if or $lead.FirstName in the HTML is shown as text or rejected by the editor.

## Suggested fix

Move the Velocity into a {{my.script}} token and reference that token from the email.
