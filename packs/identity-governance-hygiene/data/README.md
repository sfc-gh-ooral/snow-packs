# Synthetic Data Notes

The pack uses a deterministic generator at `scripts/generate-data.mjs` (`npm run generate-data`). It writes `data/csv/*.csv.gz` (loaded by `sql/setup.sql` in Live mode), `lib/mock/identity.json` (Sample mode), `data/evidence-manifest.json`, and `data/checksums.json`. Output is byte-identical for a seed.

## Published defaults

- Seed: `20261210`
- Demonstration date: `2026-12-01`
- Organization: fictional `Northstar Services`
- Email/domain suffix: `example.test`
- Identities: 240 (12 managers/directors; ~8% inactive leavers)
- Applications: 6
- Entitlements: 18 (View, Manage, Administer per application)
- Access assignments: 665
- Authentication methods: 268
- Remediation proposals: 107 (30 critical)
- SLA policy: calendar days; a proposal due on `2026-12-01` is `DUE`
- Default SLA state: 71 due, 36 overdue

## Detection rules

Findings are not hand-placed. The generator plants realistic hygiene gaps in the
population and catalog, then detects every row that matches each rule:

- **Ownerless access (15):** every assignment of an entitlement with no accountable owner.
- **Stale leaver access (13):** every inactive identity that still holds any assignment.
- **Weak authentication (46):** every active identity without a phishing-resistant method.
- **Excessive access (29):** every active Administer assignment held by a non-manager role.
- **Poor descriptions (4):** every assigned entitlement with a blank catalog description.

One featured identity is seeded with overlapping findings so Identity 360 opens on
a representative example: ID-0013 Riley Blake, with 7 findings (the next identity has 3).

`data/evidence-manifest.json` is the numeric source for the README, build guide, screenshots, and tests (`npm test` fails if the bundle or manifest drift from a fresh build). Nothing in `data/` or `lib/mock/` is hand-maintained.

All values are synthetic and illustrative. They are not a benchmark, policy recommendation, or production identity-governance dataset.
