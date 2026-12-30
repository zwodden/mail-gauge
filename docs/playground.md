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

The playground is ready to publish from the `playground/` directory. This repository does not enable GitHub Pages and does not deploy the playground.

To publish it later:

1. In the repository settings, set Pages to deploy from a branch.
2. Choose the branch and the `/playground` folder, or copy that folder to the Pages source.
3. Confirm the published page still loads `mail-gauge.js` from the same directory.

Do not point Pages at the repository root. The checker bundle and the HTML page must stay together.

## Limits

The playground runs the offline HTML rules. It does not run live link checks, DNS authentication, or Playwright layout checks. Those need Node.
