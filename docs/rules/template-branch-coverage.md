# template-branch-coverage

**Conditional branch was not exercised**

- Category: templating
- Default severity: warning

With --branches, PreMailCheck generates scenarios for Liquid, Handlebars, and the Velocity subset and reports uncovered branches.

## Why it matters

A branch that never renders in review can ship a broken else path.

## Suggested fix

Add a scenario that takes the uncovered branch, or simplify the condition.

## Limitations

Coverage follows the documented Liquid, Handlebars, and Velocity subset. It does not execute every ESP dialect.
