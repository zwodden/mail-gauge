# Self-hosted rendering

`mail-gauge render email.html --client fake-webmail --output mail-gauge-render` captures screenshots through pluggable adapters and writes an HTML report plus optional JSON.

This is not Litmus. Mail Gauge does not operate a client farm. Screenshots come from accounts, devices, and machines the user controls, or from Litmus or Email on Acid when the user supplies their own API key.

## Sending

Set `MAIL_GAUGE_SMTP_HOST`, `MAIL_GAUGE_SMTP_PORT`, `MAIL_GAUGE_SEED_TO`, and optionally `MAIL_GAUGE_SMTP_USER`, `MAIL_GAUGE_SMTP_PASS`, and `MAIL_GAUGE_SMTP_FROM`. Then pass `--send`.

Credentials stay in the environment. Do not commit them.

An ESP can sit in front of the same seed inbox. Mail Gauge does not include ESP send credentials in the repository.

## Adapters

| Adapter | How it captures | What was verified |
| --- | --- | --- |
| fake-webmail | Playwright screenshot of a local page | Local end-to-end test with the localhost catcher |
| gmail-web | Playwright plus `MAIL_GAUGE_GMAIL_STATE` | Mocked only. Needs a saved login session. Captcha and 2FA are manual. |
| outlook-web | Playwright plus `MAIL_GAUGE_OUTLOOK_STATE` | Mocked only. Same login caveats. |
| yahoo-web | Playwright plus `MAIL_GAUGE_YAHOO_STATE` | Mocked only. Same login caveats. |
| apple-mail | `osascript` and `screencapture` on macOS | Not run on this Linux environment. |
| outlook-desktop | PowerShell and Outlook COM on Windows | Not run here. Needs the user's own Microsoft 365 licence. |
| android-gmail | Android emulator or device plus `adb screencap` | Not run here. Needs an emulator and a signed-in Gmail app. |
| iphone-mail | Unsupported without a real device | Interface only, for a future device cloud. |

Save a Playwright session after logging in by hand:

```bash
npx playwright codegen --save-storage=gmail.json https://mail.google.com
```

Then set `MAIL_GAUGE_GMAIL_STATE` to that file. Session files are secrets.

## Providers

Provider calls are separate API helpers. Set `LITMUS_API_KEY` or `EMAIL_ON_ACID_API_KEY`. Those integrations were tested with mocked HTTP only. They were not tested against live Litmus or Email on Acid accounts. A provider account is what reaches a large client list. Mail Gauge itself does not.

## Variants

Pass `--scheme light`, `--scheme dark`, or `--scheme both`. If the HTML contains personalisation tokens, render also captures empty, long, and special-character scenarios. Extra files after the first are treated as language variants. Dark mode depends on the client honouring `prefers-color-scheme`.

## Report

The HTML report shows a screenshot grid, Mail Gauge findings beside each capture, a byte-difference ratio between clients, and a baseline comparison when `--baseline` points at a previous screenshot directory. `--format json` writes the same data as JSON.

The difference ratio compares PNG bytes. It is a regression signal, not a perceptual pixel diff.

## Setup, privacy, and cost

Create dedicated test inboxes. Do not use a personal mailbox. Capture sessions on infrastructure you control. Apple Mail needs a Mac. Outlook desktop needs Windows and a Microsoft 365 licence. Android capture needs an emulator or device. iPhone Mail needs a real device or a device cloud you choose later.

The email stays on infrastructure you control unless you call Litmus or Email on Acid. Those providers receive the HTML under your own account.

Costs are yours: test accounts, a Mac or Windows machine, an emulator host, and any provider subscription. Mail Gauge does not include those services.

## Limits compared with Litmus

Litmus and Email on Acid maintain many real clients and devices. Mail Gauge rendering covers the adapters above, and only when the matching machine, session, or device is available. A missing session, captcha, or 2FA prompt stops that adapter. The fake webmail adapter is for local testing, not a substitute for Gmail or Outlook.
