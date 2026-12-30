# marketo-token-default

**Marketo lead token without a default**

- Category: marketo
- Default severity: warning

Lead and company tokens should include :default= so empty fields do not leave a blank.

## Why it matters

Adobe recommends a default value on tokens such as {{lead.First Name:default=Friend}}.

## Suggested fix

Add :default=value inside the token, for example {{lead.First Name:default=friend}}.
