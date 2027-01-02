# PreMailCheck prelaunch site (v0.1.9 branded boarding experience)

Separate from the product playground. Public production is premailcheck.com. The v0.1.9 branded boarding flow, opt-in, opt-out and production deployment have been verified. Retain suppression and send launch updates only to confirmed, appropriately consented subscribers. The one-time isolation workflow was retired after its checks passed; no diagnostic capability remains in the current tree.

## Local build

Node 24; no runtime npm dependencies. From repository root:
```sh
cp playground/brand/Geist-Variable.woff2 prelaunch/public/
cp playground/brand/GeistMono-Variable.woff2 prelaunch/public/
cd prelaunch
npm test
npm run build:direct
```
The built Pages advanced-mode directory is dist-direct, including _worker.js and _routes.json. No credentials or Cloudflare configuration file are included. The production D1/variables/secrets are dashboard-managed. Never commit tokens, database dumps, private diagnostics, personal email addresses, .env/.dev.vars or live customer data. The SQL migration is reference-only; do not apply it to production automatically.

## Automated deployment

The workflow .github/workflows/cloudflare-prelaunch.yml tests pull requests and main changes. Only a successful main build can publish; automatic deployment is enabled through the repository variable PRODUCTION_AUTO_DEPLOY=true (legacy fallback PRELAUNCH_AUTO_DEPLOY=true only when unset) (verified 1 January 2027; push-triggered deployment run 53103695972 passed). Use GitHub environment cloudflare-production; restrict deployment to main where supported.

1. Cloudflare: create an account-scoped custom API token with Account / Cloudflare Pages / Edit, limited to the existing account. Do not grant DNS, billing, global or other permissions.
2. GitHub repository Settings > Secrets and variables > Actions: add CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID as secrets (or the cloudflare-production environment secrets). Enter them in GitHub directly, not in chat or code. Keep automatic deployment OFF during initial setup or incident recovery.
3. Verify the production project matches CLOUDFLARE_PAGES_PROJECT (legacy default premailcheck-prelaunch; permanent project name premailcheck after the controlled rename), custom domain premailcheck.com, and existing D1 binding WAITLIST_DB and all runtime settings and secrets are intact. Resolve unsubscribe secret isolation and test an authorized opt-out before enabling the workflow.
4. Set the repository Actions variable PRODUCTION_AUTO_DEPLOY=true (legacy fallback PRELAUNCH_AUTO_DEPLOY=true only when unset) only after first-release approval and live acceptance; this setup is complete. For an authorized manual production deployment from main, dispatch the workflow with confirmation `deploy-production`. It reads the project's actual production branch, builds and deploys only the tested artifact, then checks public homepage, privacy and readiness. It does not update DNS, secrets, D1 schema or billing. No real signup is sent by CI.
5. Check the live version, owner-approved actual delivery/confirmation/unsubscribe separately, and deployment history. Future main commits affecting prelaunch or shared fonts/workflow deploy automatically. Product/playground-only changes do not deploy the placeholder. PR tests cannot deploy.

Rollback: set PRODUCTION_AUTO_DEPLOY=false first; cancel any queued deploy, roll back to a known-good post-rotation Cloudflare production deployment using its dashboard, and verify readiness. Never delete the project, database or domain. A failed post-deploy smoke test requires investigation; it does not automatically roll back. Account API token scope is account-level Pages edit, not single-project scope; the workflow explicitly targets one existing project. Treat it as sensitive and revoke when no longer required.

Cloudflare guide: https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/

## Boarding pass design and QA

Edit `templates/boarding-pass.html` for HTML design. Keep exactly one `%%CONFIRM_URL%%` and `%%UNSUBSCRIBE_URL%%`; only the trusted runtime substitutes escaped signed URLs. Subject and plain-text alternative live in `src/boarding-pass.js`. `scripts/compile-template.mjs` embeds HTML into the Worker and materializes the original brand logo and approved holding-point illustration from compact base64-encoded PNG source assets. The generated files are not edited or committed. The two image URLs are versioned and identical for all recipients; no tracking pixels or recipient-specific image URLs. A sender avatar in Gmail or Outlook is separate from the in-message logo.

Run `npm test`, `npm run build:direct` and (after building the root checker) `node scripts/audit-boarding-pass.mjs`. The deployment gate checks a synthetic rendered message with PreMailCheck's transactional preset, including HTML/compatibility, links, accessibility and plain-text parity. One explicit exception is the postal-address warning: no verified business postal address has been supplied, and this email is a requested confirmation, not a promotional campaign. Do not invent an address; resolve applicable marketing compliance before sending launch announcements. No static checker certifies legal compliance or actual inbox/client rendering. Geist is used where available; Arial is the reliable email fallback, with no remote font loads. Actual Gmail/Outlook device evidence is a separate manual check. Never generate/send to real recipients in CI.

Confirmation and unsubscribe require user-initiated POSTs; link opening alone has no side effect. On verified API success, navigate to `/boarding-confirmed/` or `/unsubscribed/` without tokens or emails in URLs. A one-use session marker prevents misleading success text on direct access; blocked session storage renders a verified fallback view. Old signed links remain unchanged.

## Synthetic staging

From root build the prelaunch site with the steps above. Run `npm run preview:synthetic` inside `prelaunch/` and open the loopback URL printed by the tool. The preview cannot access Resend, Cloudflare or production D1; it serves an explicitly synthetic boarding pass and simulated confirmation/unsubscribe. It is not a production deployment or client rendering service. Use the [release and recovery procedures](../docs/engineering/operations.md).

### Permanent deployment configuration

Repository variables: `CLOUDFLARE_PAGES_PROJECT` selects the existing verified project, `PRODUCTION_URL` is restricted to `https://premailcheck.com`, `STAGING_URL` is the owner-only staging address, and `PRODUCTION_AUTO_DEPLOY` controls automatic production deployment. Legacy fallback names remain temporarily supported during the migration; a project dashboard rename may retain the original provider hostname. Do not change the production DNS target just to remove a legacy provider hostname. Never expose staging or bind production storage or email credentials to it. Only the `staging` branch may deploy a synthetic staging build.

### Sender domain cutover and rollback

For a root-domain From address (`@premailcheck.com`), store a dedicated sending-only, apex-restricted key in the production secret `RESEND_APEX_API_KEY`. The previous subdomain sender uses `RESEND_API_KEY`; retain that key and verified subdomain during the cutover. Add the apex key while leaving `SENDER_EMAIL` unchanged, then set `SENDER_EMAIL` to the verified apex address only after this build is deployed. Missing selected key disables new signups instead of using a mismatched key. Confirm and unsubscribe remain available. Explicit rollback: set `SENDER_EMAIL` back to the previous verified subdomain address, redeploy and verify readiness. Do not silently retry a failed send with another sender; do not put either key in staging, GitHub, source code or logs. Test only with authorized owner opt-in after the switch.


### Brand-only search visibility

The approved canonical teaser at https://premailcheck.com/ may be indexed by Google and Bing. The homepage contains accurate teaser-only search and social metadata, and the sitemap lists only the canonical root. The host-specific header exception must remain narrower than the global noindex rule: provider previews, privacy, boarding actions and results, and any missing path retain noindex. Private staging remains behind access control; its separate build continues to disallow all crawlers. The default robots group disallows unapproved agents (including model-training crawlers); named search and social-preview groups do not authorize training. No unreleased product information or tracking is added.

A true top-level 404.html prevents Cloudflare Pages' fallback from serving the homepage for unknown paths. The www-to-apex redirect is configured separately at the existing Cloudflare zone edge, preserving path and query. Do not change mail or DNS settings merely to normalize hostnames. Check live apex metadata, headers, robots, sitemap, 404 and protected paths following each deployment; Search Console and Bing submissions are owner-account operations.


### Prelaunch homepage design preview and visual QA

Run `node scripts/preview-ui.mjs` from `prelaunch/` for a loopback-only synthetic homepage preview at http://127.0.0.1:8790/. The G key toggles a noninteractive responsive grid only in this development preview. The verification widget is a fixture; submissions are explicitly rejected without storing or sending data. Do not deploy the preview server or debug script. The production build retains the original verification endpoints and contains neither development script. The browser QA in `test/ui-browser.mjs` uses network interception, actual 1440×900 and 390×844 desktop/mobile Chromium viewports, deterministic 10px blur of the captured screenshots, grid diagnostics, computed type and contrast, line wraps, keyboard/mouse/touch, one-time entry animation and reduced/no-JS fallback. Any simulated submissions are local fixture responses, never production calls. The public teaser remains brand-only, its aviation drawing and real waitlist preserved.
