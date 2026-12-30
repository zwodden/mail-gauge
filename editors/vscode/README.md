# Mail Gauge VS Code extension

This extension runs the local `mail-gauge` CLI and shows findings as diagnostics on HTML files.

It is not published to the Visual Studio Marketplace.

```bash
npm install github:zwodden/mail-gauge
```

Then load `editors/vscode` as an unpacked extension, or set `MAIL_GAUGE_CLI` to the CLI path.

The extension checks on open and save. It does not upload the email.
