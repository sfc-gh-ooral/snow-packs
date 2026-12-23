# CFO Intelligence

Give finance one source of truth for P&L, balance sheet and budget versus actual across entities, with AI-drafted variance commentary and a chat for the CFO's questions.

**[Guide](https://sfc-gh-ooral.github.io/snow-packs/packs/cfo-intelligence/)** · **[Try it with no account](https://sfc-gh-ooral.github.io/snow-packs/packs/cfo-intelligence/try/)**

![Consolidated results: KPIs against budget, an unreconciled intercompany alert and the P&L by entity with eliminations](docs/images/1-consolidated.png)

> Synthetic data and illustrative logic only. Not a close or consolidation system of record, and not accounting, audit or regulatory advice.

## What's inside

| Screen | What it does | Snowflake capability |
|---|---|---|
| Consolidated | P&L and balance sheet by entity, eliminations and group total, with a constant-currency toggle; intercompany matches; drill into any entity's cost centers | Dynamic Tables (FX translation, intercompany matching, eliminations), row access policy |
| Budget vs actual | Every line by entity and cost center ranked by impact; variance bridge; NII rate versus volume; FX effect per line | Dynamic Tables, views over them |
| Outlook | Ten closed months plus a November and December forecast against budget and the Q2 reforecast; rerun the forecast live | Snowpark Python stored procedure |
| Commentary | Drafts the period's variance narrative from a fact pack, checks every dollar figure, lets you edit and export | AI_COMPLETE |
| Ask finance | Plain-English questions with the answer, the generated SQL and the supporting rows | Cortex Agent with Cortex Analyst over a semantic view |

A **Viewing as** switch runs every screen as the group CFO role or as a UK controller role that the row access policy limits to one entity, including the AI draft and the agent.

## Prerequisites

- Node.js 20.19 or later and npm (for the app). Tested with Node 22 and Next.js 16.3.
- For Live mode: a Snowflake account on **Enterprise Edition** or higher (row access policies), a user who can use **ACCOUNTADMIN** and **SYSADMIN** to run setup, and Cortex AI (AI_COMPLETE, Cortex Analyst, Cortex Agents) available in your region or with cross-region inference enabled. The default commentary model is `claude-sonnet-4-5`; set `SNOWFLAKE_COMPLETE_MODEL` to another available model if needed.
- Setup reads the CSVs from this public repository through a Git API integration, so the account needs outbound access to github.com.

## Quick start (Sample mode, no account)

```bash
git clone https://github.com/sfc-gh-ooral/snow-packs
cd snow-packs/packs/cfo-intelligence
npm ci
npm run dev
```

Open http://localhost:3000. With no `.env.local`, the app runs on the bundled capture in `lib/mock/sample.json` (data and AI output recorded from a live run). AI actions are labeled **Sample AI response** and replay with a short delay and the same progress steps as Live mode.

## Live mode: deploy to your account

1. In a Snowsight SQL worksheet, run [`sql/setup.sql`](sql/setup.sql) top to bottom. No edits are needed. It took about 80 seconds on an XSMALL warehouse.
2. Create a key pair and register the public key on your user (commands are in [`.env.example`](.env.example)). Setup grants both `CFO_INTEL_ROLE` and `CFO_INTEL_UK_ROLE` to the user who runs it.
3. Copy `.env.example` to `.env.local` (git-ignored) and set `SNOWFLAKE_ACCOUNT`, `SNOWFLAKE_USERNAME` and `SNOWFLAKE_PRIVATE_KEY_PATH`. The app never asks for credentials in the browser.
4. Restart with `npm run dev`. The header switch shows **Live**; you can still pick **Sample**. If a live call fails, the screen shows the error; it never falls back to sample data.

To refresh the Sample bundle from your own live run: `node scripts/capture-sample.mjs` while the Live dev server runs. To rebuild the hosted example: `npm run build:example` (writes `docs/try/` and `docs/.nojekyll`).

## Objects created

All created by `sql/setup.sql` and removed by [`sql/cleanup.sql`](sql/cleanup.sql). Nothing that already exists is changed.

| Object | Name | Notes |
|---|---|---|
| Roles | `CFO_INTEL_ROLE`, `CFO_INTEL_UK_ROLE` | Pack role owns everything below; the UK role is read-only on the APP views and the agent |
| Warehouse | `CFO_INTEL_WH` | XSMALL, `AUTO_SUSPEND = 60` |
| API integration | `CFO_INTEL_GIT_API` | Read-only Git access to this repository |
| Database | `CFO_INTEL` | Schemas `RAW`, `FIN`, `APP` |
| RAW | Git repository `CFO_REPO`, stage `SEED`, 11 tables | Synthetic CSVs from `data/csv/` |
| FIN | Dynamic tables `GL_TRANSLATED`, `BUDGET_TRANSLATED`, `IC_RECON`, `ELIMINATIONS`, `CONSOLIDATED`, `BVA`; table `FORECAST_DRIVER`; procedure `RUN_DRIVER_FORECAST` | Consolidation pipeline and Snowpark forecast |
| APP | Table `ENTITY_ACCESS`, row access policy `ENTITY_RAP`, views `PL_LINES`, `BS_LINES`, `IC_MATCHES`, `NII_RATE_VOLUME`, `HEADCOUNT_V`, `OUTLOOK`, `FORECAST_RUNS`, semantic view `FINANCE_SV`, agent `FINANCE_AGENT` | What the app and agent read |

## Expected cost and time

Measured on an XSMALL warehouse in one example account (December 2026). Your numbers will vary with region, model and pricing.

| Step | Time | Cost |
|---|---|---|
| `sql/setup.sql` | about 80 s | about 0.03 warehouse credits (estimate from 80 s of XSMALL time) |
| Screens (reads) | 0.3 to 1 s each | negligible |
| Rerun forecast (Snowpark) | 7 to 10 s | negligible |
| Draft commentary (AI_COMPLETE) | 6 to 9 s | about 0.007 AI credits per draft |
| Ask finance (Cortex Agent) | 18 to 25 s | about 0.11 credits per question |

The whole build session (four setup runs, every screen and AI action, sample capture) used 0.47 warehouse credits plus the AI credits above. Run cleanup when you are done.

## Cleanup

Run [`sql/cleanup.sql`](sql/cleanup.sql) in a worksheet. It drops the database (with every table, Dynamic Table, view, policy, procedure, semantic view and agent), the warehouse, the integration and both roles. Check with `SHOW DATABASES LIKE 'CFO_INTEL'`, `SHOW WAREHOUSES LIKE 'CFO_INTEL_WH'` and `SHOW ROLES LIKE 'CFO_INTEL%'`.

## Known limitations

- Not a close or consolidation system of record: no journal workflow, no approvals, no audit trail of adjustments.
- Simplified translation: every balance sheet line translates at the month-end rate, so there is no translation reserve and no historical-rate equity.
- Eliminations cover one intercompany flow (Shared Services billing) and post only the matched amount; real groups have many more elimination rules.
- The forecast is a simple driver method (balance trend at the latest rate, three-month run rate for other lines), not a planning model.
- The figure check compares dollar figures only; it does not judge wording, percentages or reasoning. Review every draft.
- Agent answers can vary between runs and occasionally restate a figure differently; the supporting rows and SQL are shown so you can check them.
- The row access policy keys on `CURRENT_ROLE()`, so the app turns secondary roles off. Data in RAW and FIN is not behind the policy; only the APP views are.
- Sample mode replays captured answers for the suggested questions only.

## Customize with Cortex Code

- "Map my GL extract and chart of accounts to this model: show me which of my columns feed `GL_BALANCES`, `CHART_OF_ACCOUNTS` and `COST_CENTERS`, without changing any objects."
- "Add my elimination rules and reconcile the consolidated totals to my reported numbers for last quarter. List any differences."
- "Write the commentary in my house style: here is last month's published commentary; update the prompt and keep the figure check."

For the full walkthrough, see [BUILD-GUIDE.md](BUILD-GUIDE.md).

## How it works

- Dynamic Tables translate each entity's ledger to USD, match intercompany billings, post eliminations and build budget versus actual.
- The app views carry one row access policy by entity; each "Viewing as" persona is a real role.
- A Snowpark Python procedure writes the November and December forecast.
- AI_COMPLETE drafts the commentary from a fact pack built from the same views; code checks every figure.
- A Cortex Agent answers questions through Cortex Analyst over the `FINANCE_SV` semantic view.

Details, KPI formulas and the data-mapping worksheet are in [BUILD-GUIDE.md](BUILD-GUIDE.md); the synthetic data and planted stories are in [data/README.md](data/README.md).

## Work on this with Snowflake

<!-- [snow-packs:contact] -->
Your Snowflake account team can explore this use case with you, map it to your own data, and build it with you.

**[Email my account team](mailto:?subject=Snow%20Packs%3A%20CFO%20Intelligence&body=Hi%2C%0A%0AWe%27d%20like%20to%20talk%20with%20our%20Snowflake%20account%20team%20about%20the%20CFO%20Intelligence%20Snow%20Pack%3A%0Ahttps%3A%2F%2Fsfc-gh-ooral.github.io%2Fsnow-packs%2Fpacks%2Fcfo-intelligence%2F%0A%0AWhat%20we%27d%20like%20to%20do%20with%20it%3A%0A%0AWhere%20we%20are%20%28exploring%2C%20testing%20it%20in%20our%20account%2C%20or%20ready%20to%20build%20together%29%3A%0A%0AGood%20times%20to%20meet%3A%0A%0AThanks%2C)** (opens a pre-filled email you send from your own mail app). Not sure who your account team is? Email [oz.oral@snowflake.com](mailto:oz.oral@snowflake.com?subject=Snow%20Packs%3A%20CFO%20Intelligence&body=Hi%2C%0A%0AWe%27d%20like%20to%20talk%20with%20our%20Snowflake%20account%20team%20about%20the%20CFO%20Intelligence%20Snow%20Pack%3A%0Ahttps%3A%2F%2Fsfc-gh-ooral.github.io%2Fsnow-packs%2Fpacks%2Fcfo-intelligence%2F%0A%0AWhat%20we%27d%20like%20to%20do%20with%20it%3A%0A%0AWhere%20we%20are%20%28exploring%2C%20testing%20it%20in%20our%20account%2C%20or%20ready%20to%20build%20together%29%3A%0A%0AGood%20times%20to%20meet%3A%0A%0AThanks%2C) and we'll connect you.
<!-- [/snow-packs:contact] -->

## Deployment tracking

<!-- [snow-packs:tracking] -->
This pack labels what it runs and creates in your Snowflake account, so Snowflake can recognize Snow Packs deployments from standard account metadata. Nothing is sent anywhere, and the labels hold only the pack's name, version, and file: no data, user, or account details.

- Its SQL scripts set a query tag, `{"origin":"snow-packs","pack":"cfo-intelligence","version":"2026-12","event":"setup","script":"<file>"}` (the event is `setup`, `data`, `cleanup`, or `demo`), and unset it at the end.
- The databases, schemas, and warehouses it creates carry `[snow-packs:cfo-intelligence@2026-12]` in their comment.
- In live mode, the app's Snowflake sessions carry the same tag with `"event":"runtime"`.

To remove the labels, delete the lines between the `[snow-packs:tracking]` markers in the SQL scripts and the app's connection code.
<!-- [/snow-packs:tracking] -->

## License and disclaimer

Apache 2.0 (see [LICENSE](LICENSE)). This is an illustrative example provided as-is. It is not an official Snowflake product and is not supported by Snowflake Support. It contains no customer data. Review and test before any production use.

Owner: Oz Oral · Last reviewed: December 2026
