# Build guide: Auto Finance Portfolio Analytics

How this pack is put together, how its numbers are defined, and how to adapt it to your own lending data with Cortex Code (CoCo). To install and run it, see the [README](README.md). The synthetic data and its planted stories are described in [data/README.md](data/README.md).

## Outcome and users

Credit risk, collections, dealer, and finance teams watch different slices of the same loans and often define delinquency and charge-offs differently. One governed semantic view gives them the same definitions.

| User | Screen | Decision they make in the app |
|---|---|---|
| Credit risk | Credit & portfolio risk | Which segments and vintages to tighten |
| Collections | Collections queue | Which early-delinquency accounts to work first, and who works them |
| Dealer management | Dealer performance | Which dealers to flag for review |
| Finance and leadership | Portfolio overview, Ask the portfolio | Where the book is moving, in plain English |

## Architecture

```mermaid
flowchart LR
  subgraph sf [Snowflake: AUTO_FINANCE_EXAMPLE.LENDING]
    gen[GENERATOR and HASH32 in setup.sql] --> base[DEALERS, APPLICATIONS, CONTRACTS, PAYMENTS_MONTHLY, DEALER_TARGETS]
    base --> views[DEALER_MONTHLY, COLLECTIONS_QUEUE]
    base --> sv[AUTO_FINANCE_SV semantic view]
    views --> sv
    sv --> agent[AUTO_FINANCE_AGENT: Cortex Analyst tool]
    actions[COLLECTION_ACTIONS, DEALER_REVIEWS]
  end
  subgraph appLayer [App]
    src[lib/source.ts] --> sample[Sample: bundled JSON and captured AI results]
    src --> live[Live: app/api via snowflake-sdk as AUTO_FINANCE_ROLE]
  end
  live --> sv
  live --> views
  live --> agent
  live --> ai[AI_COMPLETE structured output]
  live --> actions
```

| Snowflake capability | Where it's used |
|---|---|
| `GENERATOR` and SQL UDFs | Build 1.2M applications and 4.6M payment snapshots inside Snowflake, with the same integer hash the JavaScript generator uses |
| Semantic view | One set of definitions for 17 metrics and 25 dimensions, with 7 verified queries |
| Cortex Analyst and Cortex Agents | Ask the portfolio: answer, chart, and the SQL that ran |
| `AI_COMPLETE` with structured output | Collections call summaries and dealer narratives |
| Views | Dealer funded units against target; the collections queue and its roll-risk score |
| Least-privilege role | The app reads data and writes only to the two action tables |

**Sample and Live match.** The large tables are generated in Snowflake with the same 32-bit hash that `scripts/generate-data.mjs` runs, so the bundled Sample data equals what Live mode computes. Every aggregate, dealer, and queue account was checked field by field.

**People decide.** AI suggests a next step; assignments, promises to pay, and dealer reviews are recorded as rows, never sent to a borrower or dealer system.

## KPIs

All rates are fractions in the semantic view and shown as percentages in the app. Delinquency and balance metrics are month-end snapshots, so they must be grouped or filtered by `snapshot_month`.

| KPI | Definition | Formula | Source | Screen | On the synthetic data |
|---|---|---|---|---|---|
| Funded volume | Amount financed on funded contracts | `SUM(amount_financed)` | `AUTO_FINANCE_SV.funded_amount` | Overview | — |
| Look-to-book rate | Funded contracts divided by approved applications | `SUM(funded_flag) / SUM(approved_flag)` | `look_to_book_rate` | Overview | About 41% on weekends, 63% on weekdays (story 5) |
| Decline rate | Declined applications divided by all applications | `1 − SUM(approved_flag) / COUNT(app_id)` | `decline_rate` | Dealer performance | Sunbelt Motors Group: 32% to 42% year over year (story 4) |
| Average APR | Mean APR on funded contracts | `AVG(apr)` | `avg_apr` | Overview | — |
| 30+ DPD rate | Open contracts 30 or more days past due at month-end | `SUM(dpd30_flag) / SUM(open_flag)` | `dpd30_rate` | Overview, Credit risk | 580–619 band: 4.0% to 10.1% in 12 months (story 1) |
| Annualized charge-off rate | Month's charge-offs, annualized, over open balance | `charge_offs × 12 / open_balance` | `total_charge_offs`, `open_balance_amount` | Overview | — |
| Cumulative charge-offs by vintage | Charge-offs to date over original balance, by months on book | `SUM(charge_off_amount) / SUM(amount)` by vintage and month on book | `PAYMENTS_MONTHLY`, `CONTRACTS` | Credit risk | Used 84-month, Feb–Apr 2025: 12.0% at month 15, against 2.3% (story 2) |
| First-payment default rate | Funded contracts whose first payment went 30+ days past due | `SUM(fpd_flag) / COUNT(contract_id)`, contracts funded Jan–Sep 2026 | `first_payment_default_rate` | Dealer performance | Harbor Pre-Owned: 22.9% (47 of 205), against 1.7% for the book (story 3) |
| Roll-risk score | Points ranking a 30–89 DPD account's chance of rolling further, 27 to 91 | Delinquency + FICO band + LTV + term + loan-age points | `COLLECTIONS_QUEUE.roll_risk_score` | Collections queue | 6,531 accounts in the October 2026 queue |
| Target attainment | Dealer funded units over target units | `SUM(funded_units) / SUM(target_funded_units)` | `target_attainment` | Dealer performance | — |

Dashes mean the value isn't a planted story; read it in the app. The roll-risk point values are listed in [data/README.md](data/README.md#generation-rules-summary).

## Build it with CoCo

Open the pack folder (`snow-packs/packs/auto-finance-portfolio-analytics` in the cloned repository) in Cortex Code and work through these phases. Each ends with a check.

1. **Understand the pack.** "Walk me through `AUTO_FINANCE_SV`: its tables, relationships, metrics, and verified queries, and which screen uses each metric."
   Done when you can say which metric backs each KPI above.
2. **Deploy it as-is.** Follow the README's Live mode steps, then: "Ask the agent the seven suggested questions and compare the answers with Sample mode."
   Done when the numbers match.
3. **Map your data.** "Using the Map your data table in BUILD-GUIDE.md, create views over my loan, application, and month-end payment tables with the pack's column names, read-only, and list any column I'm missing."
   Done when the views return rows with the pack's column names and one row per contract per month.
4. **Adapt the KPIs.** "Change the charge-off definition to net of recoveries and our 30+ DPD rule, update the semantic view, add verified queries, and run the eval."
   Done when every KPI above reproduces your definitions.
5. **Adapt the workflow.** "Replace the roll-risk points with our collections segmentation, show me the SQL before you deploy it, and keep the score parts visible in the account view."
   Done when collectors can see why each account is ranked where it is.
6. **Validate.** Run the checks below before anyone relies on it.

## Map your data

| Pack table.column | Meaning | Your source | Notes |
|---|---|---|---|
| `APPLICATIONS.app_id`, `dealer_id`, `app_date` | Application and the dealer that sent it | | One row per application |
| `APPLICATIONS.decision`, `decline_reason` | Credit decision | | `APPROVED` or `DECLINED` |
| `APPLICATIONS.is_funded`, `amount_financed`, `apr` | Funding outcome | | Drives look-to-book and volume |
| `APPLICATIONS.fico_band`, `ltv_pct`, `term_months`, `new_used`, `channel` | Credit and deal attributes | | Bands follow your policy cut-offs |
| `CONTRACTS.contract_id`, `funded_month`, `vintage_quarter`, `amount` | Funded loan | | Vintage cut is configurable |
| `CONTRACTS.is_first_payment_default` | First payment 30+ DPD | | Needs a full first cycle observed |
| `PAYMENTS_MONTHLY.snapshot_month`, `status_code`, `balance` | Month-end status | | One row per contract per month; none after charge-off |
| `PAYMENTS_MONTHLY.is_dpd30`, `is_dpd60`, `charge_off_amount` | Delinquency and losses | | Match your DPD and charge-off rules |
| `DEALERS.dealer_id`, `dealer_name`, `region`, `relationship_manager` | Dealer master | | |
| `DEALER_TARGETS` | Monthly unit targets by dealer | | Optional; only target attainment uses it |

## Validate

- **Reconcile.** Compare funded volume, 30+ DPD rate, and charge-offs for one month with your finance and risk reports. Investigate any difference before adding more metrics.
- **Test the semantic view.** Run the verified queries and a set of your own questions with known answers; check the SQL each answer ran.
- **Check access.** Confirm the app's role can read only what it needs and write only to the action tables.
- **Review the limitations.** Read the README's Known limitations, especially that the roll-risk score is a ranking rule, not a credit model.
