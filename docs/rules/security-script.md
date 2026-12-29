# security-script

**Script element**

- Category: security
- Default severity: error

Script tags are stripped and treated as hostile.

## Why it matters

Email clients remove JavaScript, and filters score script tags as suspicious.

## Suggested fix

Remove the script. Use ESP templating for logic. Gmail markup belongs in <script type="application/ld+json">.

## Limitations

JSON-LD for Gmail markup and Salesforce server-side AMPscript or SSJS blocks are allowed because they are processed before the message reaches the inbox.
