# Private Markets Deal Room

Give a private-markets team one workspace for deal flow and portfolio monitoring: read terms and KPIs from deal documents, flag covenant breaches and missed plans, and ask questions across every file with citations.

**[Guide](https://sfc-gh-ooral.github.io/snow-packs/packs/private-markets-deal-room/) · [Try it in your browser](https://sfc-gh-ooral.github.io/snow-packs/packs/private-markets-deal-room/try/)** (no Snowflake account needed)

![Funds and pipeline screen: a Needs attention banner, fund commitments and NAV, and net IRR, TVPI and DPI for three buyout funds](docs/images/1-funds.jpg)

> **Disclaimer.** An illustrative example on synthetic data. Every fund, company, investor and document is invented, and fund metrics are simplified. Not investment, legal, valuation or compliance advice. Not an official Snowflake product and not supported by Snowflake Support.

## What's inside

| Screen | What it does | Snowflake capability |
|---|---|---|
| Funds and pipeline | Commitments, called, distributed, NAV, net IRR, TVPI and DPI per fund; sector concentration against limits; open deals by stage; similar past deals for any IC memo | SQL views, JavaScript UDF (XIRR), Cortex Search |
| Document intake | Pick or upload a PDF; extracted terms and KPIs side by side with the page, with each answer's location boxed; re-run extraction and parsing live | AI_EXTRACT (the `citation` option is Preview), AI_PARSE_DOCUMENT, directory tables, PUT to an internal stage |
| Portfolio monitoring | Covenant tests and plan status for every held company, breaches first; drill-down with plan against actual and the covenant math | SQL views over AI_EXTRACT output and the KPI plan table |
| Ask the deal room | Questions answered from tables and documents together, with the PDF files cited | Cortex Agents, Cortex Analyst on a semantic view, Cortex Search |

## Prerequisites

- **For Sample mode:** Node.js 20.19 or later and npm. Nothing else.
- **For Live mode:** a Snowflake account (any edition) where AI_EXTRACT, AI_PARSE_DOCUMENT, Cortex Search, Cortex Analyst and Cortex Agents are available in your region, or with [cross-region inference](https://docs.snowflake.com/en/user-guide/snowflake-cortex/cross-region-inference) enabled. Run setup as ACCOUNTADMIN, or as a role that can create roles, warehouses, databases and API integrations.
- Tested with Node.js 22, Next.js 16, `snowflake-sdk` 3 and Snowflake 10.42 in an AWS US region, December 2026.

## Quick start (Sample mode)

```bash
git clone https://github.com/sfc-gh-ooral/snow-packs
cd snow-packs/packs/private-markets-deal-room
npm ci
npm run dev
```

Open http://localhost:3000. With no `.env.local`, the app runs on bundled data captured from a live run, so the numbers, extracted fields, search matches and agent answers match what Snowflake produced. AI results are labeled **Sample AI response** and take a few seconds, like the real calls. Uploads need Live mode.

## Live mode: deploy to your account

1. Open a Snowsight worksheet, paste [`sql/setup.sql`](sql/setup.sql) and run all. It takes about 2 minutes (92 seconds in testing) and ends with three check queries: extraction accuracy, the covenant and plan table, and fund metrics.
2. Create a key pair for your user and keep the private key outside the repository. The commands are in [`.env.example`](.env.example).
3. Copy `.env.example` to `.env.local` (git-ignored) and fill in `SNOWFLAKE_ACCOUNT`, `SNOWFLAKE_USERNAME` and `SNOWFLAKE_PRIVATE_KEY_PATH`.
4. Run `npm run dev` and choose **Live** in the header. Every screen now reads from your account as `PMDR_DEMO_ROLE`. If a live call fails, the app shows the error; it never falls back to sample data.

To refresh the bundled sample after changing the SQL, keep the Live dev server running and run `node scripts/capture-sample.mjs`, then `npm run build:example` for the hosted copy in `docs/try/`.

## Objects created

| Object | Name | Notes |
|---|---|---|
| Role | `PMDR_DEMO_ROLE` | Owns everything below; granted to the user who ran setup and to SYSADMIN. Holds `SNOWFLAKE.CORTEX_USER`. |
| Warehouse | `PMDR_WH` | XSMALL, `AUTO_SUSPEND = 60` |
| Database | `PRIVATE_MARKETS_DEMO` | Schemas `DEALS` (data, documents, extraction, views, search, semantic view, agent) and `APP` (uploads) |
| API integration | `PMDR_GIT_API` | Read-only access to this public repository, no secret |
| Git repository | `DEALS.PMDR_REPO` | Source of the CSVs and PDFs |
| Stages | `DEALS.PMDR_DATA`, `DEALS.DEAL_DOCS`, `APP.UPLOADS` | `DEAL_DOCS` and `UPLOADS` have directory tables and server-side encryption |
| Tables | `FUNDS`, `LP_COMMITMENTS`, `CAPITAL_CALLS`, `DISTRIBUTIONS`, `FUND_NAV_QUARTERLY`, `PORTFOLIO_COMPANIES`, `COMPANY_KPIS_QUARTERLY`, `DEALS`, `DOCUMENTS`, `DOC_TEXT`, `DOC_CHUNKS`, `EXTRACT_TEMPLATES`, `DOC_EXTRACT`, `CONFIG`, `REPORT_VALUES_KEYED`, `APP.UPLOAD_EXTRACTS` | `REPORT_VALUES_KEYED` holds the generator's own figures and is used only to measure extraction accuracy |
| Views | `REPORTED_KPIS`, `KPI_QUARTERLY`, `COVENANT_TERMS`, `COMPANY_MONITOR`, `EXTRACTION_ACCURACY`, `FUND_CASHFLOWS`, `FUND_METRICS`, `SECTOR_EXPOSURE`, `PIPELINE` | |
| Functions | `TO_NUM` (SQL), `XIRR` (JavaScript) | |
| Cortex Search service | `DEALS.DOC_SEARCH` | Over every document chunk; `TARGET_LAG = '1 day'` |
| Semantic view | `DEALS.DEAL_ROOM_SV` | Funds, companies, quarterly KPIs, covenant status, sector exposure, pipeline, deal history |
| Cortex Agent | `DEALS.DEAL_ROOM_AGENT` | Tools: Cortex Analyst on `DEAL_ROOM_SV`, Cortex Search on `DOC_SEARCH` |

Remove everything with [`sql/cleanup.sql`](sql/cleanup.sql). It drops the database and warehouse as `PMDR_DEMO_ROLE`, then the integration and role as ACCOUNTADMIN, and is safe to re-run.

## Expected cost and time

Measured on the example account in December 2026. Your rates and regions may differ.

| Step | Time | Credits |
|---|---|---|
| `sql/setup.sql`, end to end | 92 s | About 0.8: AI_EXTRACT on 53 PDFs about 0.68 (about 0.013 per document), AI_PARSE_DOCUMENT (OCR) 0.04, warehouse about 0.05, Cortex Search indexing under 0.01 |
| Re-extract one document (Document intake) | 3.7 to 11.9 s, median 7.2 s | About 0.013 |
| Upload and extract one PDF | About 6 s | About 0.013 |
| Similar past deals (Cortex Search) | 0.7 to 1.3 s | Negligible |
| One agent question | 19 to 22 s | About 0.13 (from `CORTEX_AGENT_USAGE_HISTORY`) |

The warehouse suspends after 60 seconds idle. The Cortex Search service has a 1-day target lag and is dropped by cleanup.

## Known limitations

- **Fund metrics are simplified.** Net IRR treats called capital as outflows, distributions as inflows and NAV at 30 Sep 2026 as the terminal value. There is no carried interest, fee step-down, recycling or LP-level waterfall. TVPI and DPI use paid-in capital including fees.
- **Sector exposure uses invested cost** against fund commitments, not fair value or a look-through.
- **Covenant tests use reported figures** (net debt and LTM adjusted EBITDA as printed in the company report). Real credit agreements define EBITDA with add-backs and test on the compliance certificate; adapt `COMPANY_MONITOR` to your definitions.
- **Citations are a Preview option of AI_EXTRACT.** The rest of the pack uses generally available features. Without `citation => TRUE`, extraction still works; only the page boxes go away.
- **The citation overlay** draws AI_EXTRACT's page boxes on an SVG copy of each synthetic PDF, generated alongside it. For uploaded files the app shows the PDF and the fields, without boxes.
- **Bulk extraction runs at setup**, not on a schedule. New files on the stage need `ALTER STAGE ... REFRESH` and the `DOC_EXTRACT` insert again; a stream and task would make that continuous.
- **Extraction accuracy is measured on synthetic, cleanly formatted PDFs** (28 of 28 reports had all five figures exact, and a re-run of all 53 documents returned the same value for 462 of 491 fields, ignoring a trailing "x" on multiples; 23 of the 29 differences were reworded commentary summaries, and the rest were pricing text that sometimes dropped the rate floor and three IC memo fields). Real reports with tables across pages, scans or footnotes will do worse; test on your own documents.
- **Agent answers vary between runs.** The recorded sample answers are one live run. The agent is instructed to cite files and say the data is synthetic, but check its figures against the monitoring screen.
- **Uploads** are limited to 4 MB PDFs, go to `APP.UPLOADS`, and are not added to search or monitoring.

## Customize with Cortex Code

- "Extract my KPI template from these company reports. Show me each field and where it was found on the page before you change `EXTRACT_TEMPLATES`."
- "Add my covenant definitions, including EBITDA add-backs and the test schedule, and flag breaches and thin headroom in `COMPANY_MONITOR`."
- "Index my deal memos with Cortex Search and update the agent so it answers questions with citations to the file and page."

For the full walkthrough, see [BUILD-GUIDE.md](BUILD-GUIDE.md).

## How it works

- PDFs sit on an encrypted internal stage with a directory table. `AI_PARSE_DOCUMENT` (OCR mode) reads the full text, which is chunked for Cortex Search. Setup parses every file; the app parses again on re-extract (rewriting that file's `DOC_TEXT` and `DOC_CHUNKS` rows, which `DOC_SEARCH` picks up on its next refresh) and on upload (character and chunk counts saved to `APP.UPLOAD_EXTRACTS`).
- `AI_EXTRACT` reads each document with a field template for its type (quarterly report, term sheet, IC memo) and returns a page box for every answer.
- SQL views join extracted figures with the plan table and the term-sheet covenants, and compute fund metrics from cash flows.
- A Cortex Agent answers questions with Cortex Analyst on the `DEAL_ROOM_SV` semantic view and Cortex Search over the documents.
- Architecture, KPI formulas and data mapping are in [BUILD-GUIDE.md](BUILD-GUIDE.md). The synthetic data and planted stories are in [data/README.md](data/README.md).

## Work on this with Snowflake

<!-- [snow-packs:contact] -->
Your Snowflake account team can explore this use case with you, map it to your own data, and build it with you.

**[Email my account team](mailto:?subject=Snow%20Packs%3A%20Private%20Markets%20Deal%20Room&body=Hi%2C%0A%0AWe%27d%20like%20to%20talk%20with%20our%20Snowflake%20account%20team%20about%20the%20Private%20Markets%20Deal%20Room%20Snow%20Pack%3A%0Ahttps%3A%2F%2Fsfc-gh-ooral.github.io%2Fsnow-packs%2Fpacks%2Fprivate-markets-deal-room%2F%0A%0AWhat%20we%27d%20like%20to%20do%20with%20it%3A%0A%0AWhere%20we%20are%20%28exploring%2C%20testing%20it%20in%20our%20account%2C%20or%20ready%20to%20build%20together%29%3A%0A%0AGood%20times%20to%20meet%3A%0A%0AThanks%2C)** (opens a pre-filled email you send from your own mail app). Not sure who your account team is? Email [oz.oral@snowflake.com](mailto:oz.oral@snowflake.com?subject=Snow%20Packs%3A%20Private%20Markets%20Deal%20Room&body=Hi%2C%0A%0AWe%27d%20like%20to%20talk%20with%20our%20Snowflake%20account%20team%20about%20the%20Private%20Markets%20Deal%20Room%20Snow%20Pack%3A%0Ahttps%3A%2F%2Fsfc-gh-ooral.github.io%2Fsnow-packs%2Fpacks%2Fprivate-markets-deal-room%2F%0A%0AWhat%20we%27d%20like%20to%20do%20with%20it%3A%0A%0AWhere%20we%20are%20%28exploring%2C%20testing%20it%20in%20our%20account%2C%20or%20ready%20to%20build%20together%29%3A%0A%0AGood%20times%20to%20meet%3A%0A%0AThanks%2C) and we'll connect you.
<!-- [/snow-packs:contact] -->

## Deployment tracking

<!-- [snow-packs:tracking] -->
This pack labels what it runs and creates in your Snowflake account, so Snowflake can recognize Snow Packs deployments from standard account metadata. Nothing is sent anywhere, and the labels hold only the pack's name, version, and file: no data, user, or account details.

- Its SQL scripts set a query tag, `{"origin":"snow-packs","pack":"private-markets-deal-room","version":"2026-12","event":"setup","script":"<file>"}` (the event is `setup`, `data`, `cleanup`, or `demo`), and unset it at the end.
- The databases, schemas, and warehouses it creates carry `[snow-packs:private-markets-deal-room@2026-12]` in their comment.
- In live mode, the app's Snowflake sessions carry the same tag with `"event":"runtime"`.

To remove the labels, delete the lines between the `[snow-packs:tracking]` markers in the SQL scripts and the app's connection code.
<!-- [/snow-packs:tracking] -->

## License and disclaimer

Apache 2.0, see [LICENSE](LICENSE). Fonts in `docs/fonts/` are under the SIL Open Font License. This is an illustrative example provided as-is. It is not an official Snowflake product and is not supported by Snowflake Support. All data is synthetic; review and test before any production use.

Owner: Oz Oral · Last reviewed: December 2026
