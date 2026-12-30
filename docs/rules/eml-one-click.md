# eml-one-click

**Missing one-click unsubscribe**

- Category: headers
- Default severity: warning

RFC 8058 one-click unsubscribe needs List-Unsubscribe-Post: List-Unsubscribe=One-Click and an https URI.

## Why it matters

Gmail and Yahoo bulk-sender rules expect one-click unsubscribe on marketing mail.

## Suggested fix

Add List-Unsubscribe with an https URI and List-Unsubscribe-Post: List-Unsubscribe=One-Click. Cover both headers with DKIM.

## Limitations

PreMailCheck checks header presence and syntax. It cannot verify the DKIM signature or the POST endpoint.
