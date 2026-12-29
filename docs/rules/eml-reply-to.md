# eml-reply-to

**Reply-To differs from From**

- Category: headers
- Default severity: info

When Reply-To is present, it should be intentional and well-formed.

## Why it matters

A mismatched or broken Reply-To sends replies to the wrong place.

## Suggested fix

Use a monitored mailbox in Reply-To, or omit the header.
