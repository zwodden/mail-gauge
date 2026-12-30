# platform-pardot-hml

**Account Engagement HML syntax**

- Category: platform
- Default severity: error

Account Engagement HML uses {{Recipient.FirstName}} and {{#if Recipient.FirstName}}. Conditionals nest at most three levels.

## Why it matters

Salesforce documents HML field names and a three-level nesting limit.

## Suggested fix

Use HML merge fields, and keep conditional nesting to three levels.

## Limitations

Source: Salesforce Help, Handlebars Merge Fields in Account Engagement, and Use HML Conditional Merge Fields.
