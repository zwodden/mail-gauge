# template-ampscript-script

**Incomplete AMPscript script tag**

- Category: templating
- Default severity: warning

Salesforce tag-based AMPscript needs both runat="server" and language="ampscript".

## Why it matters

Official AMPscript docs allow <script runat="server" language="ampscript">. Marketing Cloud processes that block before send. A script tag that mentions AMPscript without those attributes can leak to the inbox.

## Suggested fix

Use %%[ ]%%, %%= =%%, or a complete <script runat="server" language="ampscript"> block.
