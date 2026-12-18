# Build guide: Client Account Views at App Speed

How this pack is put together, how its numbers are defined, and how to adapt it to your own account, holdings, and activity data with Cortex Code (CoCo). To install and run it, see the [README](README.md). The synthetic data and its planted stories are described in [data/README.md](data/README.md).

## Outcome and users

Many firms copy warehouse data into a separate reporting database just to serve fast advisor and client account screens. That copy adds a nightly job, a second store to secure, and numbers that can drift from the source. This pack serves the same screens straight from Snowflake and shows what the copy costs you.

| User | Screen | Decision they make in the app |
|---|---|---|
| Advisor | Account desk | Which accounts to call first, based on flows, performance against benchmark, and copy mismatches, and what to cover on the call |
| Data operations | Architecture | Which reporting-copy breaks to send for repair, and whether the copy path is still worth keeping |
| Platform engineer | Load lab | Whether the serving layer holds its latency at market-open concurrency |
| Platform owner | Cost model | Whether serving from Snowflake costs less than the copy, using their own inputs |

## Architecture

```mermaid
flowchart LR
  subgraph sf [Snowflake: CLIENT_VIEWS_DEMO]
    gen[GENERATOR with seeded HASH] --> raw[RAW tables]
    raw --> dt[SERVING dynamic tables HOLDINGS_CURRENT_DT and ACCOUNT_SUMMARY_DT]
    dt --> it[SERVING interactive tables ACCOUNT_SUMMARY_IT and three more]
    raw --> it
    it --> iwh[CAV_IWH interactive warehouse]
    dt --> copy[REPORTING_COPY.POSITIONS_COPY]
    copy --> recon[RECON_BREAKS view]
    dt --> recon
    raw --> ai[AI_COMPLETE on CAV_WH]
  end
  subgraph appLayer [App]
    data[lib/client.ts] --> mock[Sample: lib/mock/sample.json]
    data --> live[Live: app/api via lib/live-data.ts, pooled connections, bound parameters]
  end
  live --> iwh
  live --> recon
  live --> ai
```

| Snowflake capability | Where it's used |
|---|---|
| `GENERATOR` and `HASH` | Builds 500,000 accounts and their history inside Snowflake, identically on every run |
| Dynamic tables | Current holdings and one summary row per account, with a 1-hour target lag |
| Interactive tables | The four shapes the account page reads, clustered by `(ADVISOR_ID, ACCOUNT_ID)` and refreshed by target lag |
| Interactive warehouse | `CAV_IWH` keeps the interactive tables warm; `CAV_WH` is the fallback for longer queries |
| Views | `RECON_BREAKS` compares the simulated reporting copy with the serving table |
| `AI_COMPLETE` | Drafts the cited call-prep brief from the account's summary, holdings, and activity |
| Dynamic table refresh history | Shows serving freshness on the Architecture screen |

**One query shape per widget.** Every account-page widget is a single-row or single-account lookup that filters on `ADVISOR_ID` and `ACCOUNT_ID`, the same keys the interactive tables cluster on. The page runs its four widget queries in parallel and shows each round trip.

- **Scoping is in the API.** Every query binds `ADVISOR_ID`, so asking for another advisor's account returns nothing. The README's Known limitations explains how to add a row access policy for production.
- **The copy is simulated.** `POSITIONS_COPY` stands in for a nightly ETL into a separate reporting database, with one partly failed batch recorded in `LOAD_LOG`. It lives in the same database; it isn't a real external system.
- **Load tests run in the app server.** Load lab replays the four account-page queries with pooled connections and bound parameters, then computes nearest-rank percentiles on measured round trips. Very high session counts measure the client too.
- **The cost model claims nothing.** It starts empty and computes only from the inputs you enter.

## KPIs

| KPI | Definition | Formula | Source | Screen | On the synthetic data |
|---|---|---|---|---|---|
| Market value | Value of the account's current holdings | `SUM(MARKET_VALUE)` over holdings at the latest date | `ACCOUNT_SUMMARY_IT` | Account desk | Hollis Family Trust: $3,157,076 in Sample mode |
| Book AUM | Market value across the advisor's book | `SUM(MARKET_VALUE) OVER ()` for the advisor | `ACCOUNT_SUMMARY_IT` | Account desk | — |
| YTD return | Compounded monthly return since January | `EXP(SUM(LN(1 + RETURN_PCT))) − 1` | `ACCOUNT_SUMMARY_IT` (`YTD_RETURN`) | Account desk | Hollis Family Trust: 6.76% in Sample mode |
| Benchmark YTD | Compounded monthly benchmark return since January | `EXP(SUM(LN(1 + BENCHMARK_PCT))) − 1` | `ACCOUNT_SUMMARY_IT` (`BENCH_YTD_RETURN`) | Account desk | Hollis Family Trust: 2.85% in Sample mode |
| Behind benchmark | Accounts trailing their benchmark by more than 2 points | `YTD_RETURN < BENCH_YTD_RETURN − 0.02` | `ACCOUNT_SUMMARY_IT`, app | Account desk | — |
| 7-day net flow | Deposits minus withdrawals since 2026-10-23; "Large flow" at $50,000 or more either way | `SUM(DECODE(ACTIVITY_TYPE, 'Deposit', AMOUNT, 'Withdrawal', −AMOUNT, 0))` | `ACCOUNT_SUMMARY_IT` (`NET_FLOW_7D`) | Account desk | Hollis Family Trust: $250,000 deposit on 2026-10-30 (story 3) |
| Copy mismatches | Accounts whose position count differs between the copy and the serving table | `COUNT(*) WHERE SERVING_POSITIONS <> COPY_POSITIONS` | `RECON_BREAKS` | Account desk, Architecture | 4 accounts, 8 positions instead of 10 each; 4,999,992 of 5,000,000 positions in the copy (story 1) |
| Query latency | Round trip per query under load | Nearest-rank p50, p95, p99 of measured milliseconds | Load lab, app server | Load lab | 8 sessions, market-open replay: p50 197 ms, p95 227 ms, p99 287 ms in Sample mode (story 2 trace) |
| Throughput | Queries completed per second | `queries / seconds` | Load lab | Load lab | Same run: 19.4 q/s, 0 errors |

Dashes mean the value isn't a planted story; read it in the app. Sample mode holds values captured from a live run, so Live values match except for latencies and AI text, as [data/README.md](data/README.md) explains.

## Build it with CoCo

Open the cloned repository in Cortex Code and work through these phases. Each ends with a check.

1. **Understand the pack.** "Walk me through this repo: the objects in `sql/setup.sql`, how the dynamic and interactive tables feed each other, and how the app reads data in Sample and Live mode."
   Done when you can name the table and filter behind each account-page widget.
2. **Deploy it as-is.** Follow the README's Live mode steps, then: "Query `ACCOUNT_SUMMARY_IT` and `RECON_BREAKS` for ADV-0017 and show me the results."
   Done when the Hollis Family Trust values and the four breaks match the KPI table above.
3. **Map your data.** "Using the Map your data table in BUILD-GUIDE.md, map my account, position, activity, and performance tables to the pack's RAW tables as views. Don't change any source objects."
   Done when the dynamic tables build from your views with the pack's column names.
4. **Adapt the KPIs and screens.** "Replace the YTD return with our time-weighted return from our performance system, change the large-flow threshold, and show me the before and after."
   Done when the KPI table above matches your definitions.
5. **Tighten governance.** "Add a row access policy on the interactive tables keyed to the signed-in user, and test that no advisor can read another advisor's accounts."
   Done when scoping holds in Snowflake even without the API's `ADVISOR_ID` filter.
6. **Validate.** Run the checks below before anyone relies on it.

## Map your data

| Pack table.column | Meaning | Your source | Notes |
|---|---|---|---|
| `ACCOUNTS.ACCOUNT_ID`, `ADVISOR_ID` | Account and owning advisor | | Clustering and scoping keys |
| `ACCOUNTS.ACCOUNT_NAME`, `ACCOUNT_TYPE`, `RISK_PROFILE`, `OPENED_ON` | Account attributes | | Shown on the summary |
| `POSITIONS_EOD.AS_OF_DATE`, `SECURITY_ID`, `QUANTITY`, `PRICE`, `MARKET_VALUE` | End-of-day holdings | | Latest date feeds current holdings |
| `SECURITIES.SECURITY_NAME`, `ASSET_CLASS` | Security reference data | | Allocation donut |
| `ACTIVITY.ACTIVITY_TS`, `ACTIVITY_TYPE`, `AMOUNT` | Transactions | | `Deposit` and `Withdrawal` drive flows |
| `PERFORMANCE_MONTHLY.MONTH_END`, `RETURN_PCT`, `BENCHMARK_PCT` | Monthly returns | | Compounded into YTD |
| `REPORTING_COPY.POSITIONS_COPY` | Your current reporting copy | | Point at the real copy to reconcile it |

## Validate

- **Reconcile.** Compare market value, YTD return, and 7-day flows for a sample of accounts with your current advisor platform for the same date. Investigate any difference before going further.
- **Check the guardrails.** Request another advisor's account through every API route and confirm it returns nothing. If you added a row access policy, test it directly in SQL too.
- **Measure from your servers.** Run Load lab, or a dedicated load generator, from where your API will run, at your real peak concurrency. Network distance dominates the numbers.
- **Review the limitations.** Read the README's Known limitations, including interactive warehouse billing and timeouts, and decide which ones matter for your rollout.
