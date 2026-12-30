# Rendering and client evidence

## A private simulation

```sh
npm ci
npm run build
npx playwright install chromium
node dist/cli.js render examples/render/fake.html --client fake-webmail --scheme both --output mail-gauge-render
```

The default adapter renders the supplied HTML variants in headless Chromium. Scripts and remote loads are disabled. Each scenario has its own capture. An HTML report sits beside the PNG files. Use `--format json` for machine-readable output. The optional baseline comparison compares file bytes. Compression, metadata and image size can change the ratio even if two images look alike.

The playground uses a separate sandboxed iframe and a restrictive content policy. These previews omit active content, most external assets and some email-specific markup. The resulting visuals can differ from a real email client. For actual screenshots, follow [the received-message workflow](received.md).

## Real-client test matrix

Use a dedicated mailbox with a unique subject and Message-ID per run. Record delivery before moving the message. In each application, open the exact message, wait for layout to settle, verify the visible run marker, then save a cropped PNG and its matching EML. Record the actual device settings, including theme, image blocking and zoom.

| Target | Where to capture | Inspect |
| --- | --- | --- |
| Classic Outlook on Windows | Licensed Windows test VM | Word layout, VML, MSO fallbacks, scaling |
| New Outlook and Outlook.com | Separate Windows and browser sessions | HTML/CSS behavior, buttons and dark mode |
| Gmail web, Android and iOS | Dedicated accounts in each actual client | Rewritten markup, clipping, responsive layout and inversion |
| Apple Mail | macOS and iPhone test devices | Typography, dark mode, image behavior |
| Yahoo Mail | Test webmail and mobile accounts | Selector support, links, layout |

Use a licensed rendering provider when broad coverage is needed. Confirm API access and current endpoints, obtain a test ID, poll to completion or use authenticated callbacks, match each client and theme, and verify the screenshots against known test messages. Keep provider secrets on a controlled Node runner. The current Litmus and Email on Acid helpers are **mock-tested submission experiments**. A provider response or job ID alone cannot verify a screenshot. See [Litmus API documentation](https://docs.litmus.com/) and [Email on Acid previews](https://www.emailonacid.com/help-article/campaign-precheck-email-previews/).

## Delivery and device safeguards

- `--local-mail` starts an isolated ephemeral loopback SMTP/IMAP mailbox and delivers the original input once. It ignores external ESP settings and does not alter process-wide mail credentials. It cannot be combined with `--send` or `--provider`. Local acceptance does not measure internet delivery.
- `--send` is an explicit external send of the original input to `MAIL_GAUGE_SEED_TO`. Prefer your regular ESP workflow when testing the final send pipeline. External SMTP uses implicit TLS, default port 465. Supply `MAIL_GAUGE_SMTP_HOST`, optional `MAIL_GAUGE_SMTP_PORT`, `MAIL_GAUGE_SMTP_FROM`, and optional paired `MAIL_GAUGE_SMTP_USER` and `MAIL_GAUGE_SMTP_PASS`. STARTTLS is unsupported. Plaintext is limited to unauthenticated loopback. The alternative ESP transport requires `MAIL_GAUGE_ESP_URL` over HTTPS and `MAIL_GAUGE_ESP_KEY`. Redirects are refused.
- Gmail, Outlook and Yahoo web landing pages cannot establish which message was displayed. These adapters report unsupported and never load saved browser sessions. Automatic Outlook profile import is disabled. iPhone capture needs an actual device. Import a cropped screenshot instead.
- Apple Mail and Android full-screen experiments need `MAIL_GAUGE_ALLOW_DEVICE_CAPTURE=1`, `--local-mail` and a disposable isolated device or user profile. Apple automation may create a local account which must be removed after the test. Android uses adb port forwarding and may need account setup. Native clients can contact remote servers and display unrelated data. Use only synthetic data. Confirm the selected message and actual color scheme manually. Screen captures stay unverified. These paths have no live device validation.
- The CLI returns 1 when a requested adapter fails or returns unsupported or unverified. The report still records those outcomes. Provider results are labeled separately. Keep screenshots and messages away from public artifacts.
