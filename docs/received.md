# Testing a received message

Use a dedicated test mailbox and original synthetic content. Start with one test per sending system and destination. Send through the normal campaign workflow so the ESP applies its production template, redirects, footer and signing. Record the unique Message-ID from the send log when available. An ESP campaign ID and a provider's internal message key are different identifiers.

## Try the example without an account

From the project root on the PR branch with Node 22 or later, run the following.

```sh
npm ci
npm run build
node dist/cli.js received examples/eml/seed-observation.eml --receiver mx.seed.example --expect-id '<test-77@sender.example>'
```

The file is original synthetic data. Its header claims are invented. The output should show three reported passes and an unknown folder. This file has never been sent. No account or external message request is needed for the inspection.

## Inspect an original message offline

Export the original received message as EML before forwarding or editing it. In Gmail, open the message, open More and choose [Download message](https://support.google.com/mail/answer/9261412?hl=en). Keep the receipt and screenshots in a private directory outside the repository. Run these commands from a build of the branch.

```sh
npm ci
npm run build
node dist/cli.js received ./seed.eml --format json
node dist/cli.js received ./seed.eml --placement inbox \
  --capture ./message.png --client "Apple Mail, macOS, test device" \
  --scheme dark --format html --output ./receipt-dark.html
```

Only specify `--placement` if the folder was observed. Choices are `inbox`, `spam`, `other` and `unknown` (default). No placement is inferred from authentication. If you have the sender's identifier, add `--expect-id '<test-77@quiet.example>'` with the actual identifier, including angle brackets. Duplicate or mismatching IDs fail this comparison. The local mode has no network requirement and accepts text-only EML.

The report includes a SHA-256 fingerprint, Received header count, selected Authentication-Results methods, approximate decoded HTML byte count, text presence and unsubscribe header syntax. The parser supports common MIME structures and encodings. It skips attachments marked as such and limits MIME depth and part count. EML input is limited to 2,500,000 bytes. Keep the original bytes for independent analysis. An optional `--receiver mx.seed.example` selects an exact authentication service ID. Inspect every matching field and confirm its origin. A name match alone cannot establish trust, as described in [RFC 8601](https://www.rfc-editor.org/rfc/rfc8601.html). Unsubscribe syntax cannot prove DKIM coverage, endpoint behavior or legal compliance.

### Pair with a real client view

Open the **same message** on a test device. Match the Message-ID or unique visible run marker. Record app, version, OS, viewport, image-loading setting and theme. Capture the message content only. Review the screenshot for addresses, notifications, account information, personal content and metadata before importing it. Repeat in light and dark mode with different output names. The optional PNG must have a recognizable PNG header and trailer, fit within 16 MiB and have no more than 50 million pixels. These are basic bounds checks. Use trusted screenshots.

HTML embeds the PNG, including any metadata. JSON contains image dimensions and fingerprints only. The operator is responsible for confirming that the image matches the EML, theme and client. An imported image provides a record of what a person saw. PreMailCheck cannot programmatically prove its origin. Use the test matrix in [render.md](render.md).

## Read a known test message through a mailbox API

This optional **Node-only** path has mocked HTTP tests. Live account validation is pending. It requires a delegated, short-lived OAuth access token for a dedicated test account. Obtain the token via an authorized OAuth application, using the provider's consent flow. Store it in a secret manager and inject the appropriate environment variable into this process only. Never put a token in a command argument, screenshot, issue, commit, frontend, or CI job from an untrusted branch. No refresh token or session file is needed.

| Service | Environment variable | Delegated permission | Observed folder |
| --- | --- | --- | --- |
| Gmail | `MAIL_GAUGE_GMAIL_ACCESS_TOKEN` | `https://www.googleapis.com/auth/gmail.readonly` | `SPAM`, `INBOX`, other labels or unknown. Promotions can still be in the inbox. |
| Outlook | `MAIL_GAUGE_OUTLOOK_ACCESS_TOKEN` | Microsoft Graph `Mail.Read` | Compare parent folder ID to the inbox and junkemail folder IDs. Other folders remain separate. |

These grants can read other mail in that account. Limit the account to test data. The implementation issues GET requests for a single provider key, plus two folder metadata reads for Graph. It never searches the mailbox or sends email. Both modes check the exact expected Internet Message-ID against the MIME before reporting. The provider key comes from the provider's message API or your existing test harness. Supply both identifiers from the same run. The commands below use environment variables for those identifiers.

```sh
node dist/cli.js received --mailbox gmail --message-key "$GMAIL_MESSAGE_KEY" \
  --expect-id "$EXPECTED_MESSAGE_ID" --format json
node dist/cli.js received --mailbox outlook --message-key "$GRAPH_MESSAGE_KEY" \
  --expect-id "$EXPECTED_MESSAGE_ID" --format json
```

The result describes the folder at observation time. Rules, forwarding, moves and user actions can change that folder. Record missing or delayed sends separately. Never label an unobserved message as spam. One mailbox cannot establish an inbox placement rate, reputation, or expected behavior for other recipients. Exit code 0 means inspection completed, including when the provider observed junk mail. Exit code 2 indicates an input or operational error. File output uses exclusive creation and private permissions where supported.

- [Gmail get](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/get) and [raw content and labels](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages)
- [Graph message and MIME retrieval](https://learn.microsoft.com/en-us/graph/api/message-get?view=graph-rest-1.0) and [well-known folders](https://learn.microsoft.com/en-us/graph/api/resources/mailfolder?view=graph-rest-1.0)

## Verification and rollout

1. Review the received HTML with `node dist/cli.js check ./seed.eml --coverage`. Compare it with source via the existing compare command.
2. For separate DNS-assisted checks, use `check ./seed.eml --auth`. Only pass `--client-ip` with the actual sending IP observed by the receiving system. SPF also needs the SMTP envelope identity. A recheck against current DNS can differ from the original evaluation. See [RFC 7208](https://www.rfc-editor.org/rfc/rfc7208.html).
3. Compare authentication, Message-ID, placement and screenshots against the mailbox UI. Include known negative cases, redirects rewritten by the ESP, disabled images, and light/dark mode. Do this for every provider before enabling a release gate.
4. Keep test artifacts private and expire them on a short retention schedule. The playground does not connect to mailboxes. These checks do not provide legal advice.
