# Build guide: Market Data Discovery Agent

How this pack is put together, how its numbers are defined, and how to adapt it to your own licensed market data with Cortex Code (CoCo). To install and run it, see the [README](README.md). The synthetic data and its planted stories are described in [data/README.md](data/README.md).

## Outcome and users

Firms license market and reference data, then move it through costly pipelines; even after it lands, analysts can't tell which field to use, and nobody knows which licenses earn their cost. This pack reads the vendor's tables in place and puts a catalog, the vendor's dictionary, an agent, and usage figures in one app.

| User | Screen | Decision they make in the app |
|---|---|---|
| Research analyst | Catalog, Guide / Ask the data | Which dataset and field answers the question, for example adjusted or printed close |
| Data engineer | Catalog, Join to my book | Whether a firm view over the vendor tables is enough, so no pipeline is built, and which accounts above the guideline to flag |
| Market data manager | Usage & value | Whether to keep, review, or cancel each licensed dataset at renewal |

All screens run as one least-privilege role, `MDD_ANALYST_ROLE`.

## Architecture

```mermaid
flowchart LR
  subgraph src [Source data]
    csv[Synthetic CSVs in this repo]
  end
  subgraph vendor [Snowflake: ACME_MARKET_DATA.CORE, vendor side]
    git[Git repository MDD_REPO] --> core[Vendor tables such as SECURITIES and PRICES_DAILY]
    core --> share[Share MDD_ACME_SHARE]
  end
  subgraph firm [Snowflake: MARKET_DATA_DISCOVERY, firm side]
    books[FIRM tables: client holdings, licenses, usage log] --> pos[POSITIONS_VALUED view]
    core --> pos
    core --> esg[LATEST_ESG view]
    core --> search[DICTIONARY_SEARCH Cortex Search]
    pos --> sv[MARKET_DATA_SV semantic view]
    esg --> sv
    core --> sv
    sv --> agent[MARKET_DATA_AGENT]
    search --> agent
    ah[ACCOUNT_USAGE.ACCESS_HISTORY] --> lda[LIVE_DATASET_ACCESS view]
    dec[APP.LICENSE_REVIEW_DECISIONS]
  end
  subgraph appLayer [App]
    data[lib/market-data.ts] --> mock[Sample: lib/mock/market.json]
    data --> live[Live: lib/live-data.ts via snowflake-sdk as MDD_ANALYST_ROLE]
  end
  csv --> git
  csv --> books
  live --> core
  live --> pos
  live --> agent
  live --> lda
  live --> dec
```

| Snowflake capability | Where it's used |
|---|---|
| Git repository and stage | Loads the CSVs from this public repo, with no file upload |
| Secure Data Sharing, provider side | `MDD_ACME_SHARE` carries the vendor tables; the Catalog reads them in place |
| Views over shared tables | `POSITIONS_VALUED` joins client holdings to vendor securities and prices at query time |
| Cortex Search | `DICTIONARY_SEARCH` over `DATA_DICTIONARY.description`, so the agent can cite field definitions |
| Semantic view and Cortex Analyst | `MARKET_DATA_SV` over vendor tables and firm positions |
| Cortex Agents | `MARKET_DATA_AGENT` checks the dictionary first, then writes SQL through the semantic view |
| `ACCOUNT_USAGE.ACCESS_HISTORY` | `LIVE_DATASET_ACCESS`: real queries on the vendor tables in the last 90 days (Enterprise Edition) |
| Table writes from the app | `APP.LICENSE_REVIEW_DECISIONS` stores keep, review, or cancel decisions |

**Least privilege.** `MDD_DEMO_ROLE` owns the objects and reads `ACCESS_HISTORY` only to build `LIVE_DATASET_ACCESS`, which is limited to the vendor tables. The app's `MDD_ANALYST_ROLE` gets exactly what the share carries on the vendor tables, read access to the firm objects, `USAGE` on the search service and agent, and `INSERT` on the decisions table. It has no account-wide `ACCOUNT_USAGE`, and the app connects with secondary roles off, so those grants are the whole story.

**One account plays both sides.** An account can't mount its own share, so setup creates the provider database and a real share, and the firm role reads the provider tables with the same grants the share carries. Nothing is copied into the firm database. To see the consumer side, add a second account (`ALTER SHARE MDD_ACME_SHARE ADD ACCOUNTS = <org>.<account>;`) and create a database from the share there. In production, mount the vendor's share or a Marketplace listing and point the firm views, semantic view, and search service at the mounted database. A mounted share is read-only, so `CHANGE_TRACKING` for Cortex Search is the provider's choice.

**Prices and splits.** `CLOSE_ADJ` is continuous. `CLOSE_UNADJ` is `CLOSE_ADJ` times the product of every later split ratio, so it steps on a split ex-date. Positions are valued at `CLOSE_UNADJ` on the snapshot date, because the printed price matches that date's share count. The agent's instructions tell it to use `CLOSE_ADJ` for history, charts, and returns.

## KPIs

| KPI | Definition | Formula | Source | Screen | On the synthetic data |
|---|---|---|---|---|---|
| Sector share of client value | Each sector's share of client market value on a snapshot date | `100 * RATIO_TO_REPORT(SUM(market_value)) OVER ()` by sector, where `market_value = quantity * close_unadj` | `POSITIONS_VALUED` | Join to my book | Technology 24.8% to 27.6% across the merger (story 1) |
| Top-name share | One security's share of all client value | Same formula by `security_id` | `POSITIONS_VALUED` | Join to my book | ARVN reaches 15.5% after the merger (story 1) |
| Accounts above guideline | Accounts where one name is more than 10% of the account | `COUNT` of accounts with `100 * SUM(IFF(security_id = ?, market_value, 0)) / SUM(market_value) > 10` | `POSITIONS_VALUED` | Join to my book | ARVN: 53 before, 171 after (story 1) |
| Advisor Technology exposure | Technology share of each advisor's book, before and after | `100 * SUM(IFF(sector = 'Technology', market_value, 0)) / SUM(market_value)` per snapshot | `POSITIONS_VALUED` | Join to my book | — |
| Split gap | Printed close against split-adjusted close around an ex-date | `close_unadj = close_adj * EXP(SUM(LN(ratio)))` over later splits | `PRICES_DAILY`, `CORPORATE_ACTIONS` | Catalog (dataset page) | CRVL `CLOSE_UNADJ` 1,155.80 to 294.24; `CLOSE_ADJ` 288.95 to 294.24 (story 2) |
| Dataset queries, 90 days | Queries per licensed dataset in the usage log | `COALESCE(SUM(queries), 0)` by dataset | `DATASET_USAGE_LOG`, `DATASET_LICENSES` | Usage & value | ESG scores ($45K a year): 3; fund holdings ($31K a year): 1 (story 4) |
| Dataset users | Distinct users per dataset in the usage log | `COUNT(DISTINCT user_name)` | `DATASET_USAGE_LOG` | Usage & value | — |
| Live queries | Real queries on each vendor table in this account, last 90 days | `COUNT(DISTINCT query_id)` by dataset | `LIVE_DATASET_ACCESS` | Usage & value | — |
| Vendor tables copied | Vendor-named base tables in the firm database | `COUNT(*)` from `MARKET_DATA_DISCOVERY.INFORMATION_SCHEMA.TABLES` | `INFORMATION_SCHEMA` | Catalog | 0 in Sample mode |

Dashes mean the value isn't a planted story; read it in the app. Live queries depend on your account's own history. Agent answers can vary between runs; story 3 (the agent picks `CLOSE_ADJ` and cites its dictionary entry) is described in [data/README.md](data/README.md).

## Build it with CoCo

Open the cloned repository in Cortex Code and work through these phases. Each ends with a check.

1. **Understand the pack.** "Walk me through this repo: the vendor and firm objects in `sql/setup.sql`, the grants on `MDD_ANALYST_ROLE`, and how the app reads data in Sample and Live mode."
   Done when you can say which object each screen reads and why no vendor table is copied.
2. **Deploy it as-is.** Follow the README's Live mode steps, then: "As `MDD_ANALYST_ROLE`, show Technology share of client value on both snapshot dates, and the CRVL closes around its split."
   Done when the values match the KPI table above.
3. **Map your data.** "I mounted a vendor share or Marketplace listing as `<DB>`. Using the Map your data table in BUILD-GUIDE.md, repoint `POSITIONS_VALUED`, `LATEST_ESG`, `MARKET_DATA_SV`, and `DICTIONARY_SEARCH` at it and at my holdings table. Don't copy the shared data or change source objects."
   Done when every screen loads in Live mode against your objects.
4. **Adapt the KPIs and screens.** "Change the single-name guideline from 10% to our policy limit, add the exposure measures we report, and write verified queries for our top research questions."
   Done when the KPI table above matches your definitions.
5. **Tighten governance.** "Propose least-privilege grants for our analyst, engineer, and market data manager roles. Grant only what the share carries on vendor objects, and test each role."
   Done when each role can read only its objects and no role has account-wide `ACCOUNT_USAGE`.
6. **Validate.** Run the checks below before anyone relies on it.

## Map your data

| Pack table.column | Meaning | Your source | Notes |
|---|---|---|---|
| `SECURITIES.security_id`, `ticker`, `issuer_name` | Security master keys and names | | Join key for every vendor table |
| `SECURITIES.sector`, `country` | Classification | | Drives sector and country exposure |
| `PRICES_DAILY.trade_date`, `close_adj`, `close_unadj` | Daily closes, adjusted and as printed | | Positions use `close_unadj` on the snapshot date |
| `CORPORATE_ACTIONS.action_type`, `ex_date`, `ratio`, `acquirer_security_id` | Splits, dividends, mergers | | Builds the adjustment factor and finds the merger |
| `ESG_SCORES.as_of_date`, `esg_score` | ESG scores over time | | `LATEST_ESG` keeps the latest per security |
| `DATA_DICTIONARY.table_name`, `column_name`, `description` | Vendor field definitions | | Indexed by Cortex Search; needs change tracking |
| `CLIENT_HOLDINGS.account_id`, `advisor_id`, `security_id`, `quantity`, `as_of_date` | Firm positions per snapshot | | Valued against vendor prices in place |
| `CLIENT_ACCOUNTS.client_name`, `ADVISORS.advisor_name`, `office` | Account and advisor labels | | Treat client names as sensitive |
| `DATASET_LICENSES.dataset`, `annual_cost_usd`, `renewal_date` | License terms per dataset | | Dataset names must match vendor table names |
| `DATASET_USAGE_LOG.usage_date`, `user_name`, `dataset`, `queries` | Usage history | | Replace with `ACCESS_HISTORY` once you have 90 days |

## Validate

- **Reconcile.** Compare total client value, sector exposure, and top holdings for one snapshot date with your portfolio system's official report. Investigate any difference over a few percent before going further.
- **Check the prices.** For one known split, confirm `CLOSE_ADJ` is continuous and `CLOSE_UNADJ` matches the vendor's printed history; ask the agent for that history and check it uses `CLOSE_ADJ` and cites the dictionary.
- **Check the guardrails.** As each role, confirm it can't write to the vendor database or read `ACCOUNT_USAGE` directly.
- **Review the limitations.** Read the README's Known limitations, including access-history lag and agent variability, and decide which ones matter for your rollout.
