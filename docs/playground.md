# Playground

The playground is a static page in [`playground/`](../playground/). It runs the PreMailCheck checker in the browser. HTML stays on the device. The page does not upload the template.

Build the browser bundle from the repository root:

```bash
npm ci
npm run build:playground
```

Open `playground/index.html` through a local static server, because the page loads `mail-gauge.js` as a module:

```bash
npx --yes serve playground
```

## Standalone website build

Use `npm run build:site` to build the unified branded website and checker at `site-dist/index.html`. Serve `site-dist/` locally for review. This build is intended for approved static hosting (including Hostinger); running the command locally does not alter DNS or publish a site. All fonts are self-hosted.

## GitHub Pages

The intended public URL is `https://zwodden.github.io/premailcheck/`. That URL works only after GitHub Pages is enabled: Settings, then Pages, then Source: GitHub Actions. The `Playground Pages` workflow deploys the unified website and checker directly at the repository Pages root. The same standalone build can be deployed at the custom domain root after hosting is configured. The published page must keep `index.html`, `mail-gauge.js` and `mail-gauge.generated.js` together. The generated module is rebuilt from locked dependencies for Pages and package builds. A fresh checkout needs the build step. Do not point Pages at the repository root.

## Workspace navigation

The sidebar provides Email checker, Report, Preview and Inventory views. Use the navigation toggle to hide or reveal the sidebar links. On small screens the navigation becomes a compact grid. After a check, use **Edit source** to revise the HTML. Any change to source or envelope text invalidates the previous report and prevents stale exports until a new check finishes. The score shows error, warning and informational finding counts plus an expandable category breakdown. These are findings, not a count of distinct rules.

### Inbox preview

Open **Inbox preview** in Campaign setup to see a local approximation of sender name, subject and preheader, with live character counts and fixed truncation hints (32/60/90 characters respectively). Actual email clients vary by device, font and layout. The preview is not a spam or deliverability test. Sender name is not persisted.

### Campaign brief

Open **Campaign brief** to enter expected dates, prices, offer codes, link destinations, required/forbidden text and an optional expiration date. Enter one value per line. Rechecking uses the existing `brief-match` rule; an empty brief is skipped, not counted as a pass. These are source-level checks and do not prove the content is visible or that a destination works. Edits invalidate the current report. Brief values are not remembered even when **Remember last email** is selected. Detailed exports can contain brief values; the default share-safe summary omits them.

### Review tools navigation

Campaign brief and team policy stay in Campaign setup because their requirements apply to the main scan. Other specialist checks live in **Review tools**, below the core workspace. Use its category filters to narrow by content and variants, delivery and destinations, audience and journey, or measurement. Filter changes preserve current in-tab inputs, and no selections are persisted. The Workspace sidebar lists all ten review tools under their categories. Choose a tool to reveal its category, expand it and focus its heading—even if a different category was previously filtered. Direct links such as `#ab-tool` and `#experiment-tool` work on reload. The main scan toolbar opens all Review tools. On narrow screens the shortcut list can be collapsed. No campaign inputs are transmitted or persisted by navigation.

### A/B source comparison

Open **A/B source comparison** to compare the current HTML source (variant A) with pasted variant B. Optionally enter up to 20 literal markers associated with intended changes. The existing line-position comparator flags changes that do not contain a marker; a marker match is not proof that an entire line change is intended. Additions or deletions can shift line positions. This does not evaluate test metrics or real-client rendering. Both inputs are processed locally; variant B and markers are not remembered or exported. Changes to either variant invalidate comparison results.

Use **A/B experiment analysis** for aggregate unique-recipient counts on one preselected click, conversion or open metric. It reports rates, observed absolute difference in percentage points, relative lift (undefined if A is zero) and 95% Wilson/Newcombe intervals for independent binary proportions. This is a fixed-horizon, unadjusted comparison with no winner recommendation; randomization, consistent population/denominator and tracking rules are prerequisites. Sparse samples, automated clicks and Apple Mail Privacy Protection can undermine interpretation. No counts are stored or sent.


### Team policy

Open **Team policy** to enter approved hostnames, required footer URLs, forbidden claims and literal expected UTM values. Policy fields are held only in the current tab. The UI escapes UTM values to exact matching patterns instead of accepting executable regular expressions. Existing UTM values are checked by the policy; general tracking rules identify missing campaign parameters. Rules with unconfigured policy fields are skipped, rather than counted as passed. Changes invalidate the scan, and detailed reports can include policy inputs.

### Campaign check settings

Expand **Check settings** to select Standard, Marketing, Transactional or Strict rule severity presets, the sending platform (or auto-detection), and critical or full compatibility checks. Select target clients for the bundled Can I email compatibility rule, including common desktop, web and mobile clients; defaults match the CLI/API. With no targets the rule is skipped. The report identifies the targets and bundled snapshot date. Unknown support is not verified, and independent Outlook/Gmail safeguards still run. Paste the actual plain-text alternative to check empty content, links and unsubscribe coverage. These settings and the plain-text part are not saved, even with Remember enabled; choosing a different file or sample clears plain text. Reports show the active settings. The Evidence and coverage panel records supplied inputs, detected (not executed) ESP syntax, performed/skipped rule counts and explicit out-of-scope tests. Detailed HTML and PDF exports retain this evidence, rule limitations, per-occurrence messages and skipped reasons; share-safe exports retain only allowlisted static rule text/counts and IDs. Platform and Marketo-specific rules without relevant evidence are skipped rather than counted as passed. Source detection and selected settings are not evidence of actual ESP processing or email-client rendering.

### Synthetic personalization profiles

Enable **Personalization test** in Campaign setup to run the existing empty, long and special-character scenario checks. The optional browser simulation is bounded to 250,000 source characters and 250 detected template tokens; turn it off for larger templates. After checking an email with supported variables, select a synthetic profile in Preview to inspect the isolated substitution. No ESP code, actual recipient data or template branches are executed. The simulation does not know account-level defaults or client rendering; confirm with the sending platform. Changing the option invalidates the report.

### Manual preflight checklist

After a scan, open **Manual preflight checklist** in Report for reusable human-review steps: audience/exclusions, send schedule, actual rendering, personalization, destinations, localization, consent and stakeholder approval. Set each item's status to Not reviewed, Confirmed by reviewer, Needs attention or Not applicable. These declarations are separate from automated findings and do not certify the email or approve a send. A new scan or change to the current email resets the checklist. Export its own source-free JSON summary (status, automated finding counts and timestamp), with no email source or filename. Checklist responses are not remembered.

### Landing-page alignment

Paste a destination page's HTML or visible text into **Landing-page alignment**. Compare the current email and optional brief's dates, currency prices and offer codes against static page copy. The parser excludes scripts, styles, comments and obvious hidden content. Literal matches do not prove dynamic or CSS visibility, discounts, recipient eligibility or URL availability. No facts available is reported separately, rather than as a pass. No network request is made. Inputs and results are not remembered or exported; changing the email, page or brief clears the comparison. Each source is limited to 250,000 characters.

### Localization review

Paste a localized email under **Localization review**. The current source is the reference. Review parsed language/direction attributes, added or removed link destinations, textual currency/discount differences, and possible repeated body sentences across distinct declared languages. Hidden code, comments and non-copy elements are excluded from text comparison. Regional variants sharing a language may reuse copy intentionally. Intentional localized URLs and prices can be flagged and require human review. No translation quality, client rendering or legal conclusion is implied. No data is sent, stored or exported; changing either source clears the result.

### Source vs. received HTML

Paste the HTML body of an authorized test message under **Source vs. received HTML**. The current source is the reference. Review removed or additional parsed links, possible wrappers containing the exact original URL in a query parameter, missing tags or style blocks, token-like text and size growth. Unrelated hosts are not assumed to be rewrites. This workflow is local and accepts HTML only; use CLI `compare` for received EML, and separate received-authentication and real-client workflows for actual delivery evidence. Redact personal data; results are not remembered or exported. Edits clear prior comparisons.

### Audience safety

Use **Audience safety** to compare exact, trimmed, case-sensitive opaque identifiers between a target audience, exclusions and an optional second audience. Duplicate and overlapping counts are shown, without individual IDs. No live segment logic or consent is validated. Separately, paste up to 20 fictional CSV/JSON profiles to run a limited local placeholder substitution and static checker. Inputs are bounded; no actual ESP code, dynamic branches, network or custom rules execute. Only known rule IDs, static rule titles and per-rule aggregate counts are shown. Profiles and comparisons are not remembered or exported. Use synthetic data rather than customer records.

Use **Approved version comparison** to compare the current source against pasted previously approved HTML. The review distinguishes raw source equality from changes in ordered parsed structure, copy segments, anchor destinations (including duplicates), image references, CSS and comments including conditional markup. It reports categories and counts rather than echoing source values. It is separate from the CLI's hash-based stored baseline and is not a visual diff, a replacement for review or proof of approval. Nothing is saved or transmitted.

Use **Campaign journey** to review two to eight HTML email steps, optionally including subjects, expected links and offer text. Parsed anchor destinations must match origin and path, with all expected query values present (additional tracking parameters are allowed); comments and unrelated attributes are ignored. The review flags repeated subjects, missing planned links, links belonging to other steps and missing or inconsistent offers. Shared planned links are permitted; turn off offer consistency for intentionally different offers. No live automation, send eligibility, timing, real rendering or recipient data is checked. Step content and findings remain local and are not remembered or exported.


## Preview isolation

The preview rebuilds a passive document with a restrictive content policy in an iframe without script or origin privileges. Links are inert and remote images are omitted. Rebuild the bundle after source changes. The dark and mobile controls approximate a theme or viewport. See [real-client testing](render.md) for the separate workflow. Remembering content stores it locally in the browser, so leave that option off on shared computers. Mailbox credentials and received-message inspection stay outside the playground.

## Limits

The playground runs the offline HTML rules. It does not run live link checks, DNS authentication, or Playwright layout checks. Those need Node.

The page groups findings by category and shows severity, the source line, a snippet, why the rule matters, and how to fix it. Filters cover severity, category, and search. Clicking a line number highlights that line in the source view. The preview can switch between desktop and mobile width, and between light and dark. Subject and preheader fields are optional. Export PDF, JSON, and HTML are generated in the browser. Nothing is uploaded. Direct PDF uses conservative line wrapping and represents non-ASCII characters as explicit Unicode code-point markers (for example, `[U+0BA4]`), rather than silently losing them. For readable multilingual reports, export the UTF-8 HTML report, open it locally and use the browser’s Print / Save as PDF option; available fonts depend on your device.

### Sharing reports

**Share-safe summary** is selected by default. JSON, HTML and PDF summary exports omit source snippets, filenames, URLs, campaign values and dynamic findings text; they retain counts, stable known rule IDs, line numbers and static rule-catalog guidance. The summary JSON has its own versioned schema and filename. Uncheck the option for the original detailed report and JSON structure. Detailed exports can include sensitive data. A share-safe summary is not a guarantee of anonymity; review before sharing. The on-screen checker and local source remain unchanged.

The Inventory tab lists every link, UTM value, image, merge tag, colour, and footer signal in the email. `mail-gauge inventory email.html` prints the same inventory. Live HTTP status is not requested unless you run the CLI with `--live`.

## Score

The playground score runs from 0 to 100 and has a letter grade: A at 90, B at 80, C at 70, D at 55, and F below 55.

Info findings do not reduce the score. The first error for a rule costs 12 points. Each extra error in that same rule costs 1.5 points. Warnings on an error-bearing rule add 0.8 points each. For a rule without errors, the first warning costs 4 points and each extra warning costs 0.8 points. A category can lose at most 60 points, so its sub-score cannot fall below 40. The overall score is 100 minus the sum of those capped category losses, and it cannot fall below 0.

The score is a heuristic based on reported findings, not a probability of inbox placement or a legal or rendering certification. Any blocking finding remains blocking regardless of letter grade. Skipped and unavailable checks do not improve confidence.

A typical marketing email with about a dozen contrast warnings and a few other warnings is meant to land between 55 and 75, not at 0.
