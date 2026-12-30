# Self-hosted rendering

`mail-gauge render email.html --client fake-webmail --output mail-gauge-render` captures screenshots through pluggable adapters and writes an HTML report plus optional JSON.

This is not Litmus. Mail Gauge does not operate a client farm. Native clients can use a localhost IMAP and SMTP mailbox that Mail Gauge starts itself. That path needs no Google, Microsoft, or Yahoo account.

## Local mailbox

```bash
node dist/cli.js render examples/clean/welcome.html --client apple-mail --local-mail --output mail-gauge-render
```

`--local-mail` starts a bundled IMAP and SMTP server on localhost, delivers the test email into it, and points native adapters at that mailbox. The server binds to localhost only. Credentials are local defaults and are not written to the repository.

The mailbox is a small Mail Gauge server, not GreenMail or Dovecot. It implements the IMAP commands native clients need to list and fetch the seed message: `CAPABILITY`, `LOGIN`, `LIST`, `SELECT`, `SEARCH`, `FETCH`, and `LOGOUT`.

## Sending

Without `--local-mail`, set `MAIL_GAUGE_SMTP_HOST`, `MAIL_GAUGE_SMTP_PORT`, `MAIL_GAUGE_SEED_TO`, and optionally `MAIL_GAUGE_SMTP_USER`, `MAIL_GAUGE_SMTP_PASS`, and `MAIL_GAUGE_SMTP_FROM`. Then pass `--send`.

Credentials stay in the environment. Do not commit them.

## Adapters

| Adapter | How it captures | What was verified |
| --- | --- | --- |
| fake-webmail | Playwright screenshot of a local page | Local end-to-end test with the localhost catcher |
| local mailbox | Bundled SMTP delivery and IMAP fetch | Unit and end-to-end tests on Linux |
| apple-mail | AppleScript configures a local IMAP account, then `screencapture` | Not verified on a Mac in this environment. The adapter needs macOS. |
| outlook-desktop | Outlook PRF and COM against the local IMAP mailbox | Not verified here. Needs Windows and the user's own Microsoft 365 licence. |
| android-gmail | `adb reverse` to the local IMAP ports, then `screencap` | Not verified here. Needs an emulator. Gmail may still ask for a one-time account confirmation. |
| gmail-web | Playwright plus `MAIL_GAUGE_GMAIL_STATE` | Experimental and unverified. Needs a throwaway test account the user owns. Never use a personal account. |
| outlook-web | Playwright plus `MAIL_GAUGE_OUTLOOK_STATE` | Experimental and unverified. Same throwaway-account rule. |
| yahoo-web | Playwright plus `MAIL_GAUGE_YAHOO_STATE` | Experimental and unverified. Same throwaway-account rule. |
| iphone-mail | Unsupported without a real device | Interface only, for a future device cloud. |

Gmail web, Outlook.com, and Yahoo web are experimental. They were not verified against real accounts. If you use them, create a throwaway test account that you own. Do not use a personal mailbox. Captcha and 2FA are manual. Save a Playwright session only after logging into that throwaway account:

```bash
npx playwright codegen --save-storage=gmail.json https://mail.google.com
```

Then set `MAIL_GAUGE_GMAIL_STATE` to that file. Session files are secrets.

## Providers

Provider calls are separate API helpers. Set `LITMUS_API_KEY` or `EMAIL_ON_ACID_API_KEY`. Those integrations were tested with mocked HTTP only. They were not tested against live Litmus or Email on Acid accounts.

## Variants

Pass `--scheme light`, `--scheme dark`, or `--scheme both`. If the HTML contains personalisation tokens, render also captures empty, long, and special-character scenarios. Extra files after the first are treated as language variants. Dark mode depends on the client honouring `prefers-color-scheme`.

## Report

The HTML report shows a screenshot grid, Mail Gauge findings beside each capture, a byte-difference ratio between clients, and a baseline comparison when `--baseline` points at a previous screenshot directory. `--format json` writes the same data as JSON.

The difference ratio compares PNG bytes. It is a regression signal, not a perceptual pixel diff.

## Setup, privacy, and cost

Native rendering uses the local mailbox. No provider account is required. Apple Mail needs a Mac. Outlook desktop needs Windows and a Microsoft 365 licence. Android capture needs an emulator or device. iPhone Mail needs a real device or a device cloud you choose later.

The email stays on infrastructure you control unless you call Litmus or Email on Acid, or unless you choose an experimental webmail adapter.

Costs are yours: a Mac or Windows machine, an emulator host, an Outlook licence, and any provider subscription. Mail Gauge does not include those services.

## Limits compared with Litmus

Litmus and Email on Acid maintain many real clients and devices. Mail Gauge rendering covers the adapters above, and only when the matching machine or device is available. The fake webmail adapter and the local mailbox are for self-hosted testing. They are not a substitute for Gmail or Outlook rendering.

Apple Mail on GitHub-hosted macOS runners is not enabled as a required CI job. Screen capture and Mail automation on those runners are easy to break, so that check stays a manual `workflow_dispatch` example.
