# Operations and security runbook

## Boundaries
Production: premailcheck.com existing Cloudflare Pages project selected by CLOUDFLARE_PAGES_PROJECT. Private staging uses STAGING_URL, never production subscriber storage or provider credentials. The open-source playground is separate. Do not expose product details on the placeholder. No new domains, DNS records, paid upgrades, user data exports or live emails without founder authorization. Keep production credentials exclusively in approved secret stores; track name, scope, owner and expiry in a private inventory, never the value. Do not log API responses with private settings. GitHub account 2FA/recovery and provider-specific MFA must be verified by the account owner; never share recovery codes.

## Staging and test data
Run `npm run preview:synthetic` inside `prelaunch/` after building, bound to loopback only. Static assets, synthetic token and mocked actions; no network requests to provider APIs, no real email or D1. CI uses browser route interception and in-memory SQLite fixtures. Do not assume a GitHub artifact from a public repo is private. Any remote staging environment must have explicit access control, distinct credentials and database, and must not be public production or use actual subscriber data.

## Monitoring
The read-only production health workflow runs every six hours and manually. It checks HTTPS homepage, privacy, public waitlist readiness, and PNG endpoints, without logging personal data, sending email or accessing D1. Failure flags the GitHub Actions run; maintainers review notification preferences. Scheduled GitHub runs can be delayed or disabled on inactive public repos, so this is a best-effort check, not an uptime SLA. Review provider quotas (Pages, Workers/D1 and Resend), CodeQL and Dependabot alerts weekly. Escalate sustained failures and do not modify DNS or spend without approval.

## Incident response
1. Record incident time, affected version, evidence, owner and impact; do not include subscriber data in public issues.
2. Pause automatic prelaunch publishing with PRODUCTION_AUTO_DEPLOY=false (or, before migration, PRELAUNCH_AUTO_DEPLOY=false); cancel queued deploys if unsafe. If needed disable waitlist collection in the existing project with founder authorization; preserve confirmation and opt-out.
3. Reproduce with synthetic data. Review deployment history, prior passing CI and provider logs. Never expose secret values.
4. Roll back to known-good post-rotation Pages deployment, verify homepage/privacy/config/confirmation assets and check mail only with founder approval. Avoid obsolete secret versions. If no retained artifact exists, rebuild known-good source via approved PR.
5. Record fix, acceptance proof and re-enable automatic publishing only after checks pass. Communicate impact without overclaiming.

## Database recovery
Cloudflare D1 Time Travel is always on for supported storage, with seven-day history on Workers Free. See https://developers.cloudflare.com/d1/reference/time-travel/ . Confirm recovery availability in the dashboard; never restore production blindly. Rehearse with a disposable synthetic local database, including suppression and opt-in state. Run `cd prelaunch && node --test test/recovery.test.js`: this copies a synthetic snapshot, restores it into a disposable file, checks database integrity, merges synthetic post-snapshot opt-outs, and verifies the eligible audience. It does not prove D1 Time Travel or actual cloud restore availability. A real restore requires founder approval, a recovery timestamp/bookmark and an explicit plan to preserve opt-outs since that timestamp. Never export subscriber records to GitHub or logs; any authorized long-term encrypted backup belongs in a private access-controlled system with documented retention. An old database snapshot's consent state must not reactivate opt-outs. A Pages code rollback does not roll back D1.

## Review cadence
Weekly: open issues, security alerts, dependency PRs, CI failures, quota counters, secret expiry, process exceptions. Monthly: test synthetic recovery and rollback runbook; check balances/limits. Record evidence and remaining blockers before starting the next milestone.
