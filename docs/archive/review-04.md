# Historical 0.4 review commands

Archived reference; commands may no longer match the current version. See the root README and current CLI help.

```bash
node dist/cli.js migrate examples/migrate/eloqua.html --from eloqua --to marketo
node dist/cli.js ab examples/ab/variant-a.html examples/ab/variant-b.html --variable "October tasting box"
node dist/cli.js reading-order examples/clean/welcome.html
node dist/cli.js images-off examples/clean/welcome.html
node dist/cli.js size examples/clean/welcome.html
node dist/cli.js inbox --sender "Harbor and Pine" --subject "Your October tasting box is reserved" --preheader "See the roast notes"
node dist/cli.js catch --port 2525
node dist/cli.js health examples/clean --history /tmp/mail-gauge-health.json
```

`catch` listens on localhost only and runs the checker when a test message arrives. Inbox preview truncation is an approximation. Reading order follows document order, not a real screen reader. Size suggestions use the Gmail clipping threshold and a style-size heuristic.
