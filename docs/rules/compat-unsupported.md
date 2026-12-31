# compat-unsupported

**Feature unsupported in a target client**

- Category: compat
- Default severity: warning

Reports HTML, CSS, and image features that Can I email marks unsupported in the selected clients.

## Why it matters

A feature that works in Apple Mail can disappear in Gmail or classic Outlook.

## Suggested fix

Provide a fallback, or drop the feature for the clients you must support.

## Limitations

This uses the latest bundled Can I email result per client platform. It does not render the email. Partial support is reported only in full compatibility mode. Missing or unknown support data is not verified. Other client-specific safeguards run independently.
