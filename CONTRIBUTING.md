# Contributing to Mail Gauge

Thank you for helping make pre-send checks more accurate and less noisy.

## Ground rules

- Prefer a precise rule over a larger rule count.
- Every new rule needs a passing fixture and a failing fixture.
- Do not add real customer templates, employer templates, or personal data.
- Use fictional brands and `example` domains in samples.
- Do not commit realistic provider tokens, even as fixtures. Assemble secret-shaped strings at test runtime, or use clearly fake values that the rule is not meant to treat as live credentials.
- Keep the documentation honest about limitations.

## Setup

```bash
git clone https://github.com/zwodden/mail-gauge.git
cd mail-gauge
npm install
npm run build
npm test
```

## Adding a rule

1. Add the rule to the matching file under `src/rules/`.
2. Register it through the existing category export. `src/rules/registry.ts` collects those exports.
3. Add pass and fail fixtures in `tests/rule-fixtures.ts`.
4. Run `npm run build && npm run docs:rules && npm test`.
5. Document any limitation in the rule metadata.

A rule should report a real failure mode, include a suggested fix, and avoid firing on ordinary, well-built email.

## Custom rules

A JavaScript config can supply `customRules` for local checks. See `examples/custom-rule/mail-gauge.config.mjs`. Keep project-specific rules in your own repository unless they are useful to other email developers.

Inline comments can disable a rule while a template is still being authored:

```html
<!-- mail-gauge-disable-next-line img-alt -->
```

## Pull requests

- Describe the failure mode the change catches or the false positive it removes.
- Include the fixture names or test commands you ran.
- Update `CHANGELOG.md` under Unreleased.

## Reporting bugs

Open an issue with the HTML snippet, the command you ran, the finding you expected, and the finding you got. Redact personal data and credentials first.
