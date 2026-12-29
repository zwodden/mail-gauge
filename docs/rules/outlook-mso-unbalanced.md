# outlook-mso-unbalanced

**Unbalanced MSO conditionals**

- Category: outlook
- Default severity: error

Every <!--[if mso]> needs a matching <![endif]-->.

## Why it matters

A broken conditional can hide content from every client or leak Outlook-only markup.

## Suggested fix

Pair each opening conditional with the correct closer, including the downlevel-hidden form <!--<![endif]-->.
