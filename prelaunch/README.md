# PreMailCheck prelaunch site (v0.1.7 clean maintenance baseline)

Separate from the product playground. Public production is premailcheck.com. This build has no product reveal or temporary diagnostic. The clean v0.1.7 baseline is live and the founder has completed a real signup, received and confirmed the boarding pass, and unsubscribed. The D1 row was checked by the founder and showed state `unsubscribed` on 1 January 2027. The runtime secret-isolation diagnostic also passed after Turnstile key rotation. Never rotate keys blindly; retain suppression and send launch updates only to confirmed, appropriately consented subscribers. The public diagnostic has been removed.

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

The workflow .github/workflows/cloudflare-prelaunch.yml tests pull requests and main changes. Only a successful main build can publish; automatic deployment is enabled through the repository variable PRELAUNCH_AUTO_DEPLOY=true (verified 1 January 2027). The first push-triggered deployment is being verified with this documentation-only change. Use GitHub environment cloudflare-production; restrict deployment to main where supported.

1. Cloudflare: create an account-scoped custom API token with Account / Cloudflare Pages / Edit, limited to the existing account. Do not grant DNS, billing, global or other permissions.
2. GitHub repository Settings > Secrets and variables > Actions: add CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID as secrets (or the cloudflare-production environment secrets). Enter them in GitHub directly, not in chat or code. Keep automatic deployment OFF during initial setup or incident recovery.
3. Verify the production project is premailcheck-prelaunch, custom domain premailcheck.com, and existing D1 binding WAITLIST_DB and all runtime settings and secrets are intact. Resolve unsubscribe secret isolation and test an authorized opt-out before enabling the workflow.
4. Set the repository Actions variable PRELAUNCH_AUTO_DEPLOY=true only after first-release approval and live acceptance; this setup is complete. For an authorized manual production deployment from main, dispatch the workflow with confirmation `deploy-production`. It reads the project's actual production branch, builds and deploys only the tested artifact, then checks public homepage, privacy and readiness. It does not update DNS, secrets, D1 schema or billing. No real signup is sent by CI.
5. Check the live version, owner-approved actual delivery/confirmation/unsubscribe separately, and deployment history. Future main commits affecting prelaunch or shared fonts/workflow deploy automatically. Product/playground-only changes do not deploy the placeholder. PR tests cannot deploy.

Rollback: set PRELAUNCH_AUTO_DEPLOY=false first; cancel any queued deploy, roll back to a known-good post-rotation Cloudflare production deployment using its dashboard, and verify readiness. Never delete the project, database or domain. A failed post-deploy smoke test requires investigation; it does not automatically roll back. Account API token scope is account-level Pages edit, not single-project scope; the workflow explicitly targets one existing project. Treat it as sensitive and revoke when no longer required.

Cloudflare guide: https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/
