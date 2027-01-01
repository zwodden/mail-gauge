# Repository map

| Directory | Purpose |
|---|---|
| `src/` | TypeScript local checker, CLI, integrations and rule engine |
| `tests/` | Product tests and browser fixtures |
| `examples/` | Synthetic documented examples; do not remove just because they look unused |
| `playground/` | Original browser tool and shared brand assets |
| `editors/vscode/` | Extension distribution |
| `prelaunch/` | Independent generic production placeholder, templates, waitlist and tests |
| `docs/` | Current user documentation; `docs/rules/` rule reference |
| `docs/engineering/` | Release, operations, repository and security procedures |
| `docs/archive/` | Historical references; not current behavior |
| `scripts/` | Build, generation and maintenance tooling |
| `.github/` | Workflows, dependency config, ownership and issue/PR forms |

Generated directories (`dist/`, `site-dist/`, `pages-dist/`, `prelaunch/dist-direct/`) are reproducible and ignored. Keep credentials, customer HTML, raw email, D1 exports, screenshots with personal information and private planning documents outside the public repository. Never commit anything solely because it exists locally.

The checker retains its backwards-compatible legacy command names, rule identifiers and config filenames. Retired one-time diagnostics and superseded public scripts are removed from the active tree, but historical commits remain available. Do not reuse retired diagnostics or roll back to expired secrets. Historical review documentation is archived with a link from the old path. Avoid moving files referenced by tests, package exports, GitHub Actions, public documentation links or deployments without updating references and testing.
