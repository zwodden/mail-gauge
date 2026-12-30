# Industry packs

Packs are data in `src/data/packs.json`. A contributor can add a pack with an id, required phrases, banned phrases, and optional `phi` or `calendar` checks.

```bash
node dist/cli.js pack examples/packs/pharma.html --pack pharma
node dist/cli.js pack examples/packs/event.html --pack events
node dist/cli.js pack email.html --pack healthcare --disclosure "Team-approved disclosure"
```

Covered packs: financial services and banking, insurance, healthcare, pharma, crypto, gambling, alcohol, education, ecommerce and retail, travel, real estate, recruitment, nonprofit, government, B2B SaaS, and events.

Packs do not invent regulated wording. Required disclosures come from the pack data or `--disclosure`. Pharma checks for an Important Safety Information marker. Fair balance still needs human review. Healthcare flags PHI/PII leakage signals and is not a HIPAA determination. Event checks compare a stated time and timezone with a calendar link when both are present.
