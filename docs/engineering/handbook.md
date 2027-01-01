# Engineering handbook

## Product governance
One problem-led roadmap. Track work via GitHub issues and milestones, not feature count. For each proposed feature record target user, evidence, existing alternative, gap, scoped solution, non-goals, effort, incremental costs, privacy/security impact and measurable acceptance criteria. Founder approves scope changes and any DNS or charges. Keep confidential research and subscriber data out of public issues. Maintain separate product and infrastructure roadmaps.

## Work states
Backlog → evidence & scope approved → in progress → PR / CI → acceptance review → released → monitor. Each issue links its PR, acceptance evidence and release or follow-up. Do not close an issue merely because code was written.

## Git and versioning
Use feature branches; open PR; get all required CI checks green; squash merge. No force pushes, direct production edits or bypass. Version local product and prelaunch independently using semantic versioning. Changelog, version alignment and reproducible artifacts are required for product release; tag only the approved release commit (do not tag the prelaunch as an npm product release). Current package distribution workflow builds but does not publish. Actual npm/Marketplace publishing requires separate release readiness.

## Definition of done
- Problem evidence, scope, acceptance criteria and milestone linked.
- Tests for success/failure, existing compatibility and privacy preserved.
- Lint, build, dependency audit, browser checks and relevant prelaunch QA pass.
- Brand, accessibility, mobile and error states checked where relevant.
- Review permission changes, costs, risks and customer-facing claims.
- Docs, changelog and version updated where applicable.
- Test synthetic data before production; verify live smoke checks and rollback reference.
- No production email sends or database mutations in CI. Real inbox acceptance only with explicit approval.

Read [repository map](repository-map.md) and [operations runbook](operations.md). Code coverage is an evidence metric, not a guarantee of correctness. The prelaunch source coverage baseline uses built-in Node coverage; product-wide V8 coverage is measured against all TypeScript source files with `npm run coverage` and CI on Node 22. Minimum global floors: 70% statements, 60% branches, 80% functions, 70% lines. Browser-specific checks remain separate; do not reduce thresholds to make unrelated PRs pass. Raise floors as missing tests are added. CodeQL alerts are reviewed before making scanning a mandatory merge rule.
