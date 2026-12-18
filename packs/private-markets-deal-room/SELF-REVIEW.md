# Self-review

Checked on 1 December 2026 against the catalog's CONTRIBUTING.md and TEMPLATE.md. All results are from this build session.

## Before you call it done

| Check | Result | Evidence |
|---|---|---|
| Fresh clone runs in Sample mode from the README quick start | Pass | `git clone`, `npm ci`, `npm run dev` with no `.env.local`; `scripts/check-ui.mjs` passed on every screen |
| Setup, every screen in Live mode, cleanup; cost and time recorded | Pass | Clean `setup.sql` in 92 s; `check-ui.mjs` passed in Live mode (including Re-extract and an agent question); upload tested live; cost from `CORTEX_DOCUMENT_PROCESSING_USAGE_HISTORY`, `CORTEX_AISQL_USAGE_HISTORY`, `CORTEX_AGENT_USAGE_HISTORY` and warehouse metering |
| Cleanup leaves nothing | Pass | `SHOW DATABASES/WAREHOUSES/ROLES/INTEGRATIONS` return 0 rows; cleanup re-runs cleanly on an empty account |
| `/try/` signed out: every JS and CSS returns 200 | Pass | 10 assets checked on the live Pages URL |
| Works at 390 px and desktop, light and dark | Pass | `check-ui.mjs` on the live `/try/` at 1440 px, 390 px light and 390 px dark: no sideways scroll, no console errors; landing page checked the same way |
| Leak scan of files and history | Pass | No account identifiers, user names, keys, local paths or internal hostnames; the only owner string is the public GitHub account in repository URLs |
| Planted stories visible in screenshots | Pass | Story 1: `5-company.jpg`, `6-ask.jpg`; story 2: `4-monitoring.jpg`; story 3: `1-funds.jpg`; story 4: `2-deal.jpg` |
| Invented names are not real firms | Pass | 35 company names searched; none matched a result title (a real-company control did) |

## CONTRIBUTING Musts

| Must | Result |
|---|---|
| Business problem first; one industry (Asset Management) and function (Investments) | Pass |
| Public `sfguide-` repo, Apache 2.0 LICENSE, Pages from `main:/docs` with `docs/.nojekyll` | Pass |
| Landing page: problem and outcome first, captioned screenshots with alt text naming the capability, capability per step, disclaimer, repo and docs links | Pass |
| No Snowflake logo or internal sales language | Pass |
| End-user app with navigation, drill-downs and actions | Pass |
| No-account mode, hosted at `/try/`, simulated AI labeled "Sample AI response" with 4 to 8 s staged steps | Pass |
| Live mode on the same app; failures show errors, never sample data | Pass |
| Usable at 390 px | Pass |
| App shell with wordmark and Sample/Live switch; rich screens; own look; plain pack name | Pass (see `docs/DESIGN.md`) |
| Deterministic synthetic data, stories in `data/README.md` | Pass (generator re-run gives byte-identical files) |
| Self-contained setup with dedicated DB, XSMALL warehouse, least-privilege role; cleanup removes everything | Pass |
| No credentials, account identifiers or user names in code, output or history | Pass |
| No customer names, data or internal programs; GA or labeled Preview features | Pass: the AI_EXTRACT `citation` option is Preview and is labeled Preview in the app, landing page, README and build guide; everything else is generally available |
| README: prerequisites, run steps, objects, cost and time, limitations, Customize with Cortex Code, owner and review date, license and disclaimer | Pass |
| BUILD-GUIDE.md with architecture, KPI table matching the code, CoCo phases, mapping worksheet, validation | Pass |
| Claims as possibilities; synthetic results qualified | Pass |

## Should items

| Should | Result |
|---|---|
| Template repository, description, topics | Done |
| Sample/Live switch with setup steps when there is no connection | Done |
| Capability badges in the UI | Done |
| WCAG AA contrast in both schemes | Done (`scripts/check-contrast.mjs`) |
| `docs/DESIGN.md` | Done |
| Video or GIF of the main workflow | Skipped: the six captioned screenshots cover the workflow |
| Standard Edition fallback | Not needed: the pack uses no Enterprise-only features |
