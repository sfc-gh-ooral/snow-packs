# Institutional Client Reporting

Give each institutional client live performance, holdings and fee reporting from one governed source, with an AI-drafted quarterly letter, and deliver the same data to them as a Snowflake share.

**[Guide](https://sfc-gh-ooral.github.io/snow-packs/packs/institutional-client-reporting/)** · **[Try it, no account needed](https://sfc-gh-ooral.github.io/snow-packs/packs/institutional-client-reporting/try/)** · [Build guide](BUILD-GUIDE.md) · [Data notes](data/README.md)

![Firm view: AUM, mandates ahead of benchmark, guideline breaches, fee exceptions and reports past SLA above the mandate table](docs/images/01-firm.png)

> Synthetic data only. Fernhollow Asset Management, its clients, issuers and indexes are fictional. Performance and attribution methods are simplified; this is not a GIPS-compliant calculation engine and not investment, legal or regulatory advice.

## What's inside

| Screen | What it shows | Snowflake capability |
|---|---|---|
| Firm view | Every mandate vs benchmark (QTD, YTD), guideline breaches, fee checks, report pipeline, mandate drill-down | Dynamic Tables (`POSITION_DAILY`, `RETURNS_DAILY`, `ATTRIBUTION_DAILY`), SQL views |
| Client view | One client's performance, growth chart, sector attribution, position contribution, holdings, transactions, fees | Row access policy `OPS.CLIENT_ROWS` on secure views, queried as `ICR_CLIENT_Cxx` |
| Client questions (on Client view) | Plain-language questions answered from the client's own data | Cortex Agent `CLIENT_AGENT` with Cortex Analyst over semantic view `CLIENT_REPORTING_SV`, run as the client role |
| Quarterly letter | Letter drafted from a fact pack, figure-by-figure check, approve (moves the report stage) | Cortex `AI_COMPLETE`, `OPS.LETTER_DRAFTS`, `OPS.REPORT_STATUS` |
| Deliver | The client's share, its grants, rows per shared view as firm vs client, preview rows | Secure Data Sharing (provider side), row access policy with `INVOKER_SHARE()` |

## Prerequisites

- Snowflake **Enterprise Edition** or higher (row access policies). Standard Edition has no row access policies; you could filter in the client views instead, but that is not equivalent governance.
- **ACCOUNTADMIN** to run `sql/setup.sql` (it creates roles, a warehouse, a database and shares). After setup, the app runs as the least-privilege roles it creates.
- **Cortex AI** in your region, or cross-region inference enabled: `AI_COMPLETE` with `claude-sonnet-4-5`, Cortex Analyst and Cortex Agents.
- Node.js 20.19 or later. Tested with Next.js 16.3, React 19.2 and `snowflake-sdk` 3.4 on AWS US West, December 2026.

## Quick start (Sample mode, no account)

```bash
git clone https://github.com/sfc-gh-ooral/snow-packs
cd snow-packs/packs/institutional-client-reporting
npm install
npm run dev        # http://localhost:3000
```

The app runs on bundled synthetic data recorded from a live run (`lib/mock/sample.json`). AI answers are those recorded live answers, replayed after a few seconds and labeled **Sample AI response**. Approving a letter is simulated in your browser session.

## Live mode: deploy to your account

1. Open `sql/setup.sql` in a Snowsight SQL worksheet and **Run All** as ACCOUNTADMIN. It grants `ICR_FIRM_ROLE` and the six `ICR_CLIENT_C0n` roles to the user who runs it. The last two queries should return 6 clients for the firm and 1 for `ICR_CLIENT_C02`.
2. Create a key pair and register the public key on that user (steps are in `.env.example`).
3. `cp .env.example .env.local` and set `SNOWFLAKE_ACCOUNT`, `SNOWFLAKE_USERNAME` and `SNOWFLAKE_PRIVATE_KEY_PATH`. `.env.local` is git-ignored; never commit keys.
4. `npm run dev`. The header switch shows **Live**; every screen now reads Snowflake. If a live call fails, the screen shows the error, never sample data. You can switch back to Sample at any time.

To refresh the bundled Sample data from your own live run: start Live mode right after setup and run `npm run capture-sample`. `npm run build:example` rebuilds the hosted example in `docs/try/`.

## Objects created

| Object | Name | Notes |
|---|---|---|
| Roles | `ICR_FIRM_ROLE` | Owns every object; the firm side of the app |
| | `ICR_CLIENT_C01` … `ICR_CLIENT_C06` | One per client: the share's grants, plus warehouse, semantic view and agent usage for the in-account preview |
| Warehouse | `ICR_WH` | XSMALL, `AUTO_SUSPEND = 60`, initially suspended |
| Database | `INSTITUTIONAL_REPORTING_DEMO` | Schemas `CORE` (books of record), `REPORTING` (3 dynamic tables, views), `CLIENT` (10 secure views with the row access policy), `OPS` (config, entitlements, report status, letter drafts, semantic view, agent) |
| Shares | `ICR_C01_SHARE` … `ICR_C06_SHARE` | Database, schema and the 10 `CLIENT` views; no consumer accounts added |

`sql/cleanup.sql` drops all of it and ends with `SHOW` commands that should return no rows.

## Expected cost and time

Measured on an XSMALL warehouse in December 2026 (your numbers will vary):

- **Setup:** 81 to 89 seconds end to end; under 0.1 warehouse credits (estimated from XSMALL time plus the 60-second auto-suspend; the whole build session, six setup runs and all testing, metered 0.58 credits).
- **Dynamic tables:** target lag 1 day, so they refresh about once a day while the objects exist (a few seconds each on XSMALL). Run cleanup when you are done.
- **App screens:** 0.3 to 7 seconds per screen; the firm view is the slowest.
- **Quarterly letter:** 6 to 8 seconds per draft with `AI_COMPLETE`; 13 drafts used about 0.07 AI credits in total.
- **Client questions:** 10 to 19 seconds each; about 0.1 credits per question (26 questions used 2.50 credits, from `SNOWFLAKE.ACCOUNT_USAGE.CORTEX_AGENT_USAGE_HISTORY`).

## Known limitations

- **Simplified performance methods.** Daily time-weighted returns from start-of-day weights; external flows are treated as end of day; attribution sums daily Brinson-Fachler effects arithmetically, so it differs slightly from the geometric excess return (shown on screen as a linking residual). Not GIPS-compliant.
- **Shares are previewed, not mounted.** A share can't be consumed in the account that created it, so each client's share has no consumer account. The app previews it as a client role with exactly the share's grants. Add the client's account with `ALTER SHARE ... ADD ACCOUNTS` to deliver it.
- **Client preview roles have more than the share.** They also get warehouse usage and access to the semantic view and agent so the in-account preview and questions work; a consumer account would bring its own compute.
- **Guideline checks run at quarter end only** (holdings on 30 September), not on every day.
- **Fee checks cover tiered AUM schedules on quarter-end AUM.** No minimum fees, performance fees or average-AUM billing.
- **Letters can only be as good as the fact pack.** The figure check confirms every number in a draft appears in the fact pack; it does not check wording or tone. A person still approves every letter.
- **Sample mode** answers only the four suggested questions per client; other questions need Live mode.
- Data is synthetic: 6 clients, 8 mandates, 66 securities, business days from 31 December 2025 to 30 September 2026.

## Customize with Cortex Code

- "Explain this pack's data model and map my holdings, transactions and returns tables to `CORE`, without changing any objects. Then rebuild `ATTRIBUTION_DAILY` with my attribution methodology."
- "Rewrite the quarterly letter prompt in `lib/letter.ts` to follow my firm's letter template, keep the fact pack rule, and show me three drafts to compare."
- "Set up the share for one client against a real consumer account, and show me exactly what they can query and what the row access policy hides."

For the full walkthrough, see [BUILD-GUIDE.md](BUILD-GUIDE.md).

## How it works

- `sql/setup.sql` generates deterministic synthetic books of record (no random seed drift: every value comes from a hash of fixed keys).
- Three dynamic tables turn holdings and prices into daily weights, returns and sector attribution; views roll them up to 1M, QTD and YTD.
- Ten secure views in `CLIENT` carry one row access policy: the firm role sees everything, a client role or a consumer reading through that client's share sees only its rows.
- The app reads firm screens as `ICR_FIRM_ROLE` and client screens, questions and the delivery preview as the client's role. Details are in [BUILD-GUIDE.md](BUILD-GUIDE.md).

## Work on this with Snowflake

<!-- [snow-packs:contact] -->
Your Snowflake account team can explore this use case with you, map it to your own data, and build it with you.

**[Email my account team](mailto:?subject=Snow%20Packs%3A%20Institutional%20Client%20Reporting&body=Hi%2C%0A%0AWe%27d%20like%20to%20talk%20with%20our%20Snowflake%20account%20team%20about%20the%20Institutional%20Client%20Reporting%20Snow%20Pack%3A%0Ahttps%3A%2F%2Fsfc-gh-ooral.github.io%2Fsnow-packs%2Fpacks%2Finstitutional-client-reporting%2F%0A%0AWhat%20we%27d%20like%20to%20do%20with%20it%3A%0A%0AWhere%20we%20are%20%28exploring%2C%20testing%20it%20in%20our%20account%2C%20or%20ready%20to%20build%20together%29%3A%0A%0AGood%20times%20to%20meet%3A%0A%0AThanks%2C)** (opens a pre-filled email you send from your own mail app). Not sure who your account team is? Email [oz.oral@snowflake.com](mailto:oz.oral@snowflake.com?subject=Snow%20Packs%3A%20Institutional%20Client%20Reporting&body=Hi%2C%0A%0AWe%27d%20like%20to%20talk%20with%20our%20Snowflake%20account%20team%20about%20the%20Institutional%20Client%20Reporting%20Snow%20Pack%3A%0Ahttps%3A%2F%2Fsfc-gh-ooral.github.io%2Fsnow-packs%2Fpacks%2Finstitutional-client-reporting%2F%0A%0AWhat%20we%27d%20like%20to%20do%20with%20it%3A%0A%0AWhere%20we%20are%20%28exploring%2C%20testing%20it%20in%20our%20account%2C%20or%20ready%20to%20build%20together%29%3A%0A%0AGood%20times%20to%20meet%3A%0A%0AThanks%2C) and we'll connect you.
<!-- [/snow-packs:contact] -->

## Deployment tracking

<!-- [snow-packs:tracking] -->
This pack labels what it runs and creates in your Snowflake account, so Snowflake can recognize Snow Packs deployments from standard account metadata. Nothing is sent anywhere, and the labels hold only the pack's name, version, and file: no data, user, or account details.

- Its SQL scripts set a query tag, `{"origin":"snow-packs","pack":"institutional-client-reporting","version":"2026-12","event":"setup","script":"<file>"}` (the event is `setup`, `data`, `cleanup`, or `demo`), and unset it at the end.
- The databases, schemas, and warehouses it creates carry `[snow-packs:institutional-client-reporting@2026-12]` in their comment.
- In live mode, the app's Snowflake sessions carry the same tag with `"event":"runtime"`.

To remove the labels, delete the lines between the `[snow-packs:tracking]` markers in the SQL scripts and the app's connection code.
<!-- [/snow-packs:tracking] -->

## License and disclaimer

Apache 2.0, see [LICENSE](LICENSE). This is an illustrative example provided as-is, not an official Snowflake product, and not supported by Snowflake Support. It contains no customer data. Review and test before any production use.

Owner: Oz Oral · Last reviewed: December 2026
