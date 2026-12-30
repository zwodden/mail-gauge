# link-live

**Live link check**

- Category: links
- Default severity: error

When enabled, public http(s) links are requested with SSRF protections.

## Why it matters

A 404 or timeout is a broken campaign even when the HTML looks valid.

## Suggested fix

Repair or replace the failing URL.

## Limitations

Live checks are off by default. Unsubscribe and one-click links are never requested. Private, local, and metadata hosts are refused. Some servers reject automated HEAD requests.
