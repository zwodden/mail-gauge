# platform-hubspot-required

**HubSpot required email variables**

- Category: platform
- Default severity: error

Coded HubSpot emails need an unsubscribe variable and the company address variables.

## Why it matters

HubSpot documents unsubscribe_link and site_settings company fields as required for CAN-SPAM on coded templates.

## Suggested fix

Add {{ unsubscribe_link }} and the site_settings company name and address variables.

## Limitations

Source: HubSpot HubL variables, required email template variables. The drag-and-drop editor can insert these separately.
