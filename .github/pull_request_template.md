## Outcome and scope

Describe the business problem and what this change adds or fixes.

## Contribution guide checklist

For catalog additions, follow [CONTRIBUTING.md](../CONTRIBUTING.md), complete every item, or explain an exception below. For site-only changes, mark pack-specific items not applicable.

- [ ] GitHub Pages landing page explains the problem and vision, and shows the finished product with captioned screenshots of the running app. Screenshots reviewed for real data and secrets.
- [ ] The app runs in no-account mode on synthetic data from a fresh clone (`setup` is `local`), and in live mode against Snowflake with self-contained setup and cleanup.
- [ ] 2–8 card preview screenshots added at `assets/packs/<id>-<n>.jpg`, listed in `images` with descriptive `alt` captions.
- [ ] A least-privilege option is offered (not only ACCOUNTADMIN). The pack has no `LICENSE` file of its own; the repository's Apache 2.0 license covers it.
- [ ] In-app callouts name the Snowflake capability behind each component and identify mocked behavior.
- [ ] README includes prerequisites and deploy steps for a customer's own account.
- [ ] README includes a Customize with Cortex Code section with example prompts.
- [ ] No customer names, logos, data, identifiers, identifiable business logic, or secrets (including history, screenshots, and URLs).
- [ ] Named owner and last-reviewed date are present.
- [ ] Validation notes include test dates and environments; limitations, costs, and cleanup are documented.
- [ ] Ran `python scripts/stamp_tracking.py` after the last SQL or connection-code change: every script sets and unsets the Snow Packs query tag, every database, schema, and warehouse carries the `[snow-packs:<id>@<updated>]` comment marker, and every live-mode Snowflake connection carries the runtime tag. The generated "Talk to Snowflake" contact (README, app, landing page) is present.
- [ ] One `packs.json` entry and its industry/vertical metadata are added or updated.
- [ ] Links were verified while signed out; restricted links are labeled and enforce access at the destination.
- [ ] `demoUrl` is empty if no hosted example exists; no temporary login URLs are included.
- [ ] Pack licensing and disclaimer are documented.

## Verification

- [ ] JSON is valid; JavaScript passes syntax checks.
- [ ] Search, Industry/Function filters, reset, and empty results work.
- [ ] Mobile (375px), light/dark mode, and keyboard navigation were checked.
- [ ] No third-party scripts, analytics, customer content, or official logo assets were added.

Owner:
Last reviewed:
Deployment test date/environment (or explicitly state not tested):
Exceptions and known gaps:
