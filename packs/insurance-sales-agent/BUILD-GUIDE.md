# Build guide: Insurance Sales Performance Agent

How this pack is put together, how its numbers are defined, and how to adapt it to your own sales and claims data with Cortex Code (CoCo). To install and run it, see the [README](README.md). The synthetic data and its planted stories are described in [data/README.md](data/README.md).

## Outcome and users

Field reps who sell vehicle service contracts, GAP, and other F&I products through car dealers get static BI reports that show what changed. They need to explain why, in the same metric definitions the BI reports use, and see only their own territory.

| User | Snowflake role | Decision they make in the app |
|---|---|---|
| Regional sales director | `INSURANCE_SALES_DEMO_ROLE` | Which regions, dealer groups, and products need attention, and where to send reps |
| Field rep | `INSURANCE_SALES_REP_ROLE` | Which dealers in their territory to visit next, and what to bring to the visit |

The **View as** switch changes the Snowflake role, so the row access policy, not app code, decides what each persona sees.

## Architecture

```mermaid
flowchart LR
  subgraph src [Source data]
    gen[scripts/generate-data.mjs, seed 20261112] --> csv[data/csv load files]
    gen --> mockjson[data/mock/dataset.json]
  end
  subgraph sf [Snowflake: INSURANCE_SALES_DB.SALES]
    csv --> stage[LOAD_STAGE]
    stage --> base[REPS, DEALERS, PRODUCTS, CONTRACTS_SOLD, CLAIMS, DEALER_FINANCED_DEALS, MARKET_BENCHMARKS]
    base --> views[DEALER_PRODUCT_MONTHLY, CLAIM_CAUSES_MONTHLY, MARKET_SHARE_MONTHLY]
    views --> sv[INSURANCE_SALES_SV with 10 verified queries]
    sv --> agent[INSURANCE_SALES_AGENT]
    views --> brief[AI_COMPLETE visit brief]
    pol[TERRITORY_POLICY and TERRITORY_ACCESS] -.-> base
  end
  subgraph appLayer [App]
    data[lib/sales-data.ts] --> sample[Sample: lib/mock-source.ts]
    data --> live[Live: app/api via lib/snowflake.ts, one role per persona]
  end
  mockjson --> sample
  live --> views
  live --> sv
  live --> agent
  live --> brief
```

| Snowflake capability | Where it's used |
|---|---|
| Stage, file format, `COPY` | Loads the generated CSV files |
| Views at a monthly grain | Every metric aggregates from one dealer × product × month grid, so totals agree across screens |
| Row access policy | `TERRITORY_POLICY` on `DEALERS.TERRITORY` limits the rep role to one territory |
| Semantic view | `INSURANCE_SALES_SV`: metrics, synonyms, AI SQL-generation instructions, and 10 verified queries; the agent's source, with the same metric formulas the screens compute from the monthly views |
| Cortex Agent and Cortex Analyst | `INSURANCE_SALES_AGENT` answers "why" questions with a chart, the SQL, and a Verified query badge |
| `AI_COMPLETE` | Visit prep brief on Dealer detail, from the dealer's numbers |
| `METRIC_DEFINITIONS` table | The shared definitions behind the "Matches BI report" link |

**Governance lives in Snowflake, not the app.** `TERRITORY_POLICY` passes every row unless `INSURANCE_SALES_REP_ROLE` is in the session; then it passes only territories mapped to that role in `TERRITORY_ACCESS`. All three views join `DEALERS`, so the policy carries through to the semantic view, the agent, and the brief. `MARKET_SHARE_MONTHLY` left-joins dealers but keeps only states where the role can see at least one dealer, so a rep sees market units only for states in their territory. The app opens one connection per persona role. Neither role owns anything, and every user-supplied value is a bind variable. The agent explains data; it never takes action, and pinned insights stay in the browser.

**Periods are fixed.** "This year" (`TTM`) is Dec 2025 to Nov 2026 and "last year" (`PRIOR_TTM`) is Dec 2024 to Nov 2025, set in the views' `PERIOD` column. Year-over-year deltas compare the two.

**Loss ratio is a sales view.** It is claims paid in a period over premium written in the same period, not an earned-premium actuarial measure, and it splits into frequency and severity so a rep can see which one moved. Dealers whose volume stops show very high loss ratios from run-off; [data/README.md](data/README.md) explains the effect.

**Verified queries were tuned against the agent.** In our November 2026 check, Cortex Analyst's SQL for the 10 verified questions was 9 equivalent and 1 close by manual comparison (the automatic LLM judge didn't run; the close one, tire & wheel claims by area, used a six-month window shifted one month earlier), and all five suggested questions used a verified query for both roles. That evaluation added three AI SQL-generation instructions: a $20K premium floor when ranking dealers by loss ratio, "groups" means `DEALER_GROUP`, and "areas" means 3-digit ZIP. It also added logical columns for every primary key, which Cortex Analyst requires.

## KPIs

| KPI | Definition | Formula | Source | Screen | On the synthetic data |
|---|---|---|---|---|---|
| Written premium | Premium on contracts sold in the period | `SUM(premium)` | `INSURANCE_SALES_SV` (`perf`) | Territory overview, Dealer explorer | — |
| Contracts sold | Contracts sold in the period | `SUM(contract_count)` | `INSURANCE_SALES_SV` (`perf`) | Territory overview, Dealer explorer | Southeast −13.8% YoY (story 1) |
| Attach rate | Financed contracts over financed deals; above 100% is possible across products | `SUM(financed_contract_count) / NULLIF(SUM(financed_deal_count) / COUNT(DISTINCT product_key), 0)` | `INSURANCE_SALES_SV` (`perf`) | Territory overview, Dealer detail | Summit Auto Group 93.7% to 108.8% (story 3) |
| Loss ratio | Claims paid over premium written in the same period | `SUM(paid_amount) / NULLIF(SUM(premium), 0)` | `INSURANCE_SALES_SV` (`perf`) | Territory overview, Dealer detail | Georgia GAP 52.9% to 86.3% (story 2) |
| Claim frequency | Paid claims per contract sold | `SUM(claim_count) / NULLIF(SUM(contract_count), 0)` | `INSURANCE_SALES_SV` (`perf`) | Dealer detail | Georgia GAP 9.0% to 8.3% (story 2); Tire & Wheel ZIP 334 cluster 1.09 vs. 0.39 claims per contract, last 6 months (story 4) |
| Claim severity | Paid amount per paid claim | `SUM(paid_amount) / NULLIF(SUM(claim_count), 0)` | `INSURANCE_SALES_SV` (`perf`) | Dealer detail | Georgia GAP $4,383 to $7,704 (story 2) |
| Market share | Our contracts over total market units for the same state, product, and month | `SUM(our_unit_count) / NULLIF(SUM(market_unit_count), 0)` | `INSURANCE_SALES_SV` (`share`) | Territory overview, Ask the agent | Texas VSC 23.2% to 20.8% |

Dashes mean the value isn't a planted story; read it in the app. Source names the semantic view table; the screens apply the same formula to `DEALER_PRODUCT_MONTHLY` and `MARKET_SHARE_MONTHLY`. Sample and Live numbers match because both come from the same seeded generator, as [data/README.md](data/README.md) explains.

## Build it with CoCo

Open the cloned repository in Cortex Code and work through these phases. Each ends with a check.

1. **Understand the pack.** "Walk me through this repo: the tables and views in `sql/setup.sql`, the semantic view's metrics and verified queries, the row access policy, and how the app reads data in Sample and Live mode."
   Done when you can say which semantic view metric backs each KPI card.
2. **Deploy it as-is.** Follow the README's Live mode steps, then: "Query `INSURANCE_SALES_SV` for contracts sold by region this year and last year, as the director role and as the rep role."
   Done when the director sees every region and the rep sees only Southeast Inland.
3. **Map your data.** "Using the Map your data table in BUILD-GUIDE.md, build views over my sales, claims, and dealer tables with the pack's table shapes. Don't change any source objects, and show me the SQL first."
   Done when the three monthly views return rows on your data.
4. **Adapt the KPIs and screens.** "Align the semantic view metrics with my BI report definitions, keep the names identical, add verified queries from my top BI questions, and run the evaluation."
   Done when the KPI table above matches your definitions and the evaluation reports no wrong answers.
5. **Tighten governance.** "Replace `TERRITORY_ACCESS` with a role-to-territory mapping from our CRM, add a policy for each rep role, and test every role with the View as switch."
   Done when each rep sees only their dealers on every screen and in agent answers.
6. **Validate.** Run the checks below before anyone relies on it.

## Map your data

| Pack table.column | Meaning | Your source | Notes |
|---|---|---|---|
| `DEALERS.DEALER_ID`, `DEALER_NAME`, `DEALER_GROUP` | Selling dealer and its group | | Group drives the explorer filter |
| `DEALERS.STATE`, `ZIP`, `REGION`, `TERRITORY`, `REP_ID` | Geography and coverage | | `TERRITORY` is the row access policy column |
| `PRODUCTS.PRODUCT_CODE`, `PRODUCT_NAME`, `EXPECTED_LOSS_RATIO` | Product catalog | | Expected loss ratio is the benchmark in the loss-ratio-by-product verified query |
| `CONTRACTS_SOLD.CONTRACT_ID`, `DEALER_ID`, `PRODUCT_CODE`, `SALE_DATE`, `PREMIUM` | Contracts written | | Written premium and contracts sold |
| `CONTRACTS_SOLD.FINANCED_FLAG`, `VEHICLE_CONDITION` | Financed `'Y'`, new or used | | Financed flag is the attach-rate numerator |
| `CLAIMS.CONTRACT_ID`, `PAID_DATE`, `PAID_AMOUNT`, `CAUSE`, `STATUS` | Claims on contracts | | Only `STATUS = 'PAID'` counts |
| `DEALER_FINANCED_DEALS.DEALER_ID`, `MONTH`, `FINANCED_DEALS` | Financed vehicle deals per dealer and month | | Attach-rate denominator; also defines the monthly grid |
| `MARKET_BENCHMARKS.STATE`, `PRODUCT_CODE`, `MONTH`, `MARKET_UNITS` | Total market units | | Market-share denominator |
| `TERRITORY_ACCESS.ROLE_NAME`, `TERRITORY` | Which role sees which territory | | Replace with your CRM mapping |

## Validate

- **Reconcile.** Compare written premium, contracts sold, attach rate, and loss ratio by region with your BI report for the same twelve months. Investigate any difference before going further.
- **Check the guardrails.** As each rep role, ask the agent and open screens for a dealer, state, and region outside the territory. Each should return nothing.
- **Evaluate the agent.** Run the semantic view evaluation on your verified queries and read every generated SQL statement you can't match automatically.
- **Review the limitations.** Read the README's Known limitations and decide which ones matter for your rollout.
