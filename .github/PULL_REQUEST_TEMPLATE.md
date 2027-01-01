## Why
Link the issue or milestone. What problem or risk does this change address? Include scope and non-goals.

## Change and evidence
Describe the implementation and exact acceptance criteria; link test evidence. For a UI change include desktop/mobile evidence; for a rule include a passing and failing synthetic fixture.

## Definition of done
- [ ] Linked issue and acceptance criteria; no unapproved feature expansion
- [ ] Existing compatibility and privacy preserved; no real customer data or secrets
- [ ] Brand and accessibility checked where applicable
- [ ] Required CI checks pass, including PreMailCheck's own boarding pass QA
- [ ] Security, dependency and permission impact reviewed; no unapproved costs or DNS changes
- [ ] Docs/changelog/version updated when appropriate
- [ ] Rollback or recovery plan identified; production smoke tests after eligible deployment

## Release / risk
State affected services (local core, playground, prelaunch), rollout and rollback. No live sends in CI.
