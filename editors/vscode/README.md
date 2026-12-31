# PreMailCheck VS Code extension

The extension runs the local PreMailCheck CLI and shows findings as diagnostics on HTML files. It does not upload the email.

It is not published to the Visual Studio Marketplace. For the current development build:

```bash
npm install github:zwodden/premailcheck
```

Load `editors/vscode` as an unpacked extension. The extension uses `PREMAILCHECK_CLI` if set, then the existing `MAIL_GAUGE_CLI`, otherwise tries the `premailcheck` command and falls back to `mail-gauge` if the first executable is missing. The command **PreMailCheck: Check Email** is available; the old command ID remains registered for existing keybindings. Extension version: 0.6.0.
