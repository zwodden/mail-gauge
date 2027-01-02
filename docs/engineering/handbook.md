# Engineering handbook

## Product governance
One problem-led roadmap. Track work via GitHub issues and milestones, not feature count. For each proposed feature record target user, evidence, existing alternative, gap, scoped solution, non-goals, effort, incremental costs, privacy/security impact and measurable acceptance criteria. Founder approves scope changes and any DNS or charges. Keep confidential research and subscriber data out of public issues. Maintain separate product and infrastructure roadmaps.

## Delivery methodology: Agile, Scrumban and Kaizen

Use lightweight Scrumban: one-week planning/review cycles and a continuous Kanban flow, guided by customer problems and evidence. The private delivery project is the source of truth for prioritized work; public issues carry only non-sensitive acceptance criteria. Milestones remain acceptance gates rather than calendar promises.

- Monday: review market/user feedback, prioritize the backlog, define one sprint goal and select a small set of ready work items. Tuesday–Thursday: build, test, document and review in small increments. Friday: demonstrate the completed increments, review staging if applicable, obtain founder approval for production releases, and review outcomes. At the end of the sprint, capture one or two Kaizen improvements and their follow-up owners/acceptance checks.
- Work states: Backlog → Ready → In progress → QA → Staging / Review → Approved → Done. Blocked work is explicitly flagged; do not silently roll it forward. Preserve the existing milestone and issue acceptance gates. An item is Ready only when evidence, scope/non-goals, acceptance tests, dependencies, risks and cost are clear and scope is approved where required.
- Start with a work-in-progress limit of one primary implementation item and at most one expedited critical security/service item. Finish or unblock before starting more. Security/incident work can interrupt a sprint, but cannot bypass CI, security, recovery, staging or applicable approval gates. Replan at review rather than committing to uncertain release dates.
- For each delivery item, link evidence, issue, branch/PR, tests, review and deploy/rollback evidence where applicable. Use the private board for non-public details and distinguish synthetic simulations from live validation. Never put credentials, subscriber data or unreleased product strategy in public issues or PRs.
- Kaizen: capture recurring friction, defects, security risks, performance, costs and feedback; prioritize small measurable improvements; verify their outcome in the following sprint. Prefer free tooling, maintainability and privacy rather than process overhead.
- Review lead/cycle time, completed accepted increments, escaped defects, relevant test/coverage and CodeQL results, analysis accuracy, infrastructure use/cost and authentic customer feedback. Establish baselines before setting numerical targets. Review bottlenecks rather than rewarding issue count.

## Work states
Backlog → Ready (evidence & scope approved) → In progress → QA (PR / CI) → Staging / Review → Approved → Done (released and verified when applicable) → monitor. Blocked is a visibility state, not an acceptance waiver. Each issue links its PR, acceptance evidence and release or follow-up. Do not close an issue merely because code was written.

## Git and versioning
Use feature branches; open PR; get all required CI checks green; squash merge. No force pushes, direct production edits or bypass. Version local product and prelaunch independently using semantic versioning. Changelog, version alignment and reproducible artifacts are required for product release; tag only the approved release commit (do not tag the prelaunch as an npm product release). Current package distribution workflow builds but does not publish. Actual npm/Marketplace publishing requires separate release readiness.

## Definition of done
- Problem evidence, scope, acceptance criteria and milestone linked.
- Tests for success/failure, existing compatibility and privacy preserved.
- Lint, build, dependency audit, browser checks and relevant prelaunch QA pass.
- Brand, accessibility, mobile and error states checked where relevant.
- Review permission changes, costs, risks and customer-facing claims.
- Docs, changelog and version updated where applicable.
- Test synthetic data before production; explicit founder approval of the exact production PR before deployment; verify live smoke checks and rollback reference.
- No production email sends or database mutations in CI. Real inbox acceptance only with explicit approval.

Read [repository map](repository-map.md) and [operations runbook](operations.md). Code coverage is an evidence metric, not a guarantee of correctness. The prelaunch source coverage baseline uses built-in Node coverage; product-wide V8 coverage is measured against all TypeScript source files with `npm run coverage` and CI on Node 22. Minimum global floors: 70% statements, 60% branches, 80% functions, 70% lines. Browser-specific checks remain separate; do not reduce thresholds to make unrelated PRs pass. Raise floors as missing tests are added. CodeQL results are mandatory under the protected default-branch ruleset; do not bypass the rule or allow missing results. The gate requires High/Critical security findings and error-level alerts to be resolved or appropriately reviewed according to repository policy.
