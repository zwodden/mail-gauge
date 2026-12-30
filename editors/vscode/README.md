# PreMailCheck VS Code extension

This extension runs the local `mail-gauge` CLI and shows findings as diagnostics on HTML files.

It is not published to the Visual Studio Marketplace.

```bash
npm install github:zwodden/premailcheck#v0.5.0
```

Then load `editors/vscode` as an unpacked extension, or set `MAIL_GAUGE_CLI` to the CLI path. The extension version is 0.5.2.

The extension checks on open and save. It does not upload the email.
