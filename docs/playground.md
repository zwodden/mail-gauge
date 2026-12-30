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

The intended public URL is `https://zwodden.github.io/mail-gauge/`. That URL works only after GitHub Pages is enabled: Settings, then Pages, then Source: GitHub Actions. The `Playground Pages` workflow builds `playground/` and deploys that folder. The published page must keep `index.html` and `mail-gauge.js` together. Do not point Pages at the repository root.

## Limits

The playground runs the offline HTML rules. It does not run live link checks, DNS authentication, or Playwright layout checks. Those need Node.

The page groups findings by category and shows severity, the source line, a snippet, why the rule matters, and how to fix it. Filters cover severity, category, and search. Clicking a line number highlights that line in the source view. The preview can switch between desktop and mobile width, and between light and dark. Subject and preheader fields are optional. Export PDF, JSON, and HTML are generated in the browser. Nothing is uploaded.
