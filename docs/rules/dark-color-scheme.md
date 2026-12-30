# dark-color-scheme

**Missing color-scheme meta**

- Category: dark-mode
- Default severity: warning

Declare supported colour schemes so clients do not invert the email blindly.

## Why it matters

Apple Mail and Outlook.com use color-scheme and supported-color-schemes when deciding how to apply dark mode.

## Suggested fix

Add <meta name="color-scheme" content="light dark"> and <meta name="supported-color-schemes" content="light dark">.
