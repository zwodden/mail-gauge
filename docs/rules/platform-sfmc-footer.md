# platform-sfmc-footer

**Marketing Cloud unsubscribe string**

- Category: platform
- Default severity: warning

Marketing Cloud emails should include %%unsub_center_url%% or another documented unsubscribe personalization string.

## Why it matters

Salesforce documents %%unsub_center_url%% as the unsubscribe center link for Email Studio messages.

## Suggested fix

Add <a href="%%unsub_center_url%%">Unsubscribe</a>.

## Limitations

Source: Salesforce Help, Personalization Strings in Email Studio. Account footer settings can add this automatically.
