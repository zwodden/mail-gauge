# Playground

The playground is a static page in [`playground/`](../playground/). It runs the Mail Gauge checker in the browser. HTML stays on the device. The page does not upload the template.

Build the browser bundle from the repository root:

```bash
npm install
npm run build:playground
```

Open `playground/index.html` through a local static server, because the page loads `mail-gauge.js` as a module:

```bash
npx --yes serve playground
```

## GitHub Pages

The `Playground Pages` workflow builds `playground/` and deploys that folder. The published page must keep `index.html` and `mail-gauge.js` together. Do not point Pages at the repository root.

## Limits

The playground runs the offline HTML rules. It does not run live link checks, DNS authentication, or Playwright layout checks. Those need Node.
