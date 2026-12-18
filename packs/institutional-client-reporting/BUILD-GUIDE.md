# Build guide: Institutional Client Reporting

How the pack is built, how its numbers are defined, and how to adapt it to your own books of record with Cortex Code (CoCo). Commands, objects, cost and limitations are in the [README](README.md); the synthetic data and planted stories are in [data/README.md](data/README.md).

## 1. Outcome and users

Quarter-end reporting to institutional clients pulls performance, holdings, fees and commentary from different places, and per-client data feeds are built one at a time. This pack puts them on one set of governed views.

| User | Uses | Decision |
|---|---|---|
| Client service / reporting lead | Firm view, report pipeline | Which reports can go out, which need a fix first |
| Portfolio manager, compliance | Mandate drill-down, guideline checks | How to explain or cure a breach |
| Fee operations | Fee checks | Whether to reissue an invoice |
| Relationship manager | Client view, quarterly letter | Approve the letter and send the pack |
| The client (pension, endowment, insurer) | Portal view, share, questions | Read and query its own numbers |

## 2. Architecture

```mermaid
flowchart LR
  subgraph CORE[CORE: books of record]
    C[CLIENTS / MANDATES / GUIDELINES]
    S[SECURITIES / PRICES_DAILY / SECURITY_RETURNS]
    H[HOLDINGS_DAILY / TRANSACTIONS / CASH_FLOWS]
    B[BENCHMARKS / BENCHMARK_WEIGHTS]
    F[FEE_SCHEDULES / FEE_INVOICES]
  end
  subgraph REP[REPORTING]
    P[[POSITION_DAILY<br/>dynamic table]] --> R[[RETURNS_DAILY<br/>dynamic table]]
    P --> A[[ATTRIBUTION_DAILY<br/>dynamic table]]
    V[PERIOD_RETURNS, SECTOR_ATTRIBUTION_QTD,<br/>POSITION_CONTRIBUTION_QTD, LIMIT_CHECKS, FEE_CHECK]
  end
  H --> P
  S --> P
  B --> P
  R --> V
  A --> V
  subgraph CL[CLIENT: secure views + row access policy OPS.CLIENT_ROWS]
    CV[MANDATES, PERFORMANCE, HOLDINGS, SECTOR_ATTRIBUTION,<br/>POSITION_CONTRIBUTION, TRANSACTIONS, FEES, ...]
  end
  V --> CV
  CV --> SH[(ICR_Cxx_SHARE<br/>one per client)]
  CV --> SV[CLIENT_REPORTING_SV<br/>semantic view] --> AG[CLIENT_AGENT<br/>Cortex Agent]
  V --> APP[Next.js app]
  CV --> APP
  AG --> APP
  APP -->|AI_COMPLETE| L[OPS.LETTER_DRAFTS<br/>OPS.REPORT_STATUS]
```

| Capability | Where it is used |
|---|---|
| Dynamic Tables | `POSITION_DAILY` (start-of-day weights and security returns per mandate, portfolio and benchmark), `RETURNS_DAILY`, `ATTRIBUTION_DAILY`; target lag 1 day |
| Row access policy | `OPS.CLIENT_ROWS(client_id)` on all 10 `CLIENT` secure views |
| Secure Data Sharing (provider side) | `ICR_C01_SHARE` … `ICR_C06_SHARE`, each with the database, `CLIENT` schema and 10 views |
| Cortex `AI_COMPLETE` | Quarterly letter from a fact pack (`lib/letter.ts`) |
| Semantic view, Cortex Analyst, Cortex Agents | `OPS.CLIENT_REPORTING_SV` and `OPS.CLIENT_AGENT`, called with `SNOWFLAKE.CORTEX.DATA_AGENT_RUN` as the client role |

**How governance is enforced.** The policy returns true when `ICR_FIRM_ROLE` is in the session, or when `OPS.CLIENT_ENTITLEMENTS` maps the row's `client_id` to `CURRENT_ROLE()` (in-account client roles) or to `INVOKER_SHARE()` (a consumer reading through that client's share). The app connects with secondary roles off, so a client screen only sees what that one role sees. Cortex Analyst runs the SQL it generates as the calling role, so client questions are filtered by the same policy; there is no separate filter in the prompt.

**Method notes.** Daily portfolio return is `Σ wᵢ,ₜ₋₁ · rᵢ,ₜ` with start-of-day weights from prior-day holdings, so a client flow booked at end of day doesn't count as performance. Period returns link daily returns geometrically. Benchmarks hold fixed weights, rebalanced daily. Sector attribution is Brinson-Fachler per day (selection includes interaction), summed over the quarter; the gap to geometric excess return is shown as a linking residual.

## 3. KPIs

| KPI | Definition | Formula | Source | Screen | On the synthetic data |
|---|---|---|---|---|---|
| Period return | Time-weighted portfolio return over 1M, QTD or YTD | `EXP(SUM(LN(1 + port_return))) - 1` | `REPORTING.PERIOD_RETURNS` over `RETURNS_DAILY` | Firm, Client | M05 Q3 +12.99% vs +11.75% |
| Excess return | Portfolio minus benchmark period return | `port_return - bench_return` | `CLIENT.PERFORMANCE` | Firm, Client | M05 Q3 +1.24 pp (story 1) |
| Allocation effect | Return from sector over/underweight | `(wp − wb) · (rb_s − rb)` per day, summed | `ATTRIBUTION_DAILY` | Client | — |
| Selection effect | Return from security choice in a sector (incl. interaction) | `wp · rp_s − wp · rb_s` per day, summed | `ATTRIBUTION_DAILY` | Client | M03 Health Care selection drives Q3 |
| Active contribution | A position's contribution to excess return | `Σₜ (wp − wb) · (rᵢ − rb)` | `POSITION_CONTRIBUTION_QTD` | Client, Letter | Tessavane Biologics +1.08 of +1.14 pp, 95% (story 3) |
| Sector / position weight | Share of mandate market value at quarter end | `market_value / SUM(market_value)` | `HOLDINGS_LATEST`, `LIMIT_CHECKS` | Firm drill-down | M05 Technology 33.26% vs 30% (story 1) |
| Expected fee | Tiered annual rate on each AUM slice, quarterly | `Σ tiers (min(AUM, to) − from)⁺ · bps / 10,000 / 4` | `REPORTING.FEE_CHECK` | Firm | M06 Q3 overbilled $18,175.64 (story 2) |
| Days in stage | Days since the report entered its current stage | `DATEDIFF(day, stage_entered, as_of_date)` | `OPS.REPORT_STATUS` | Firm, Letter | C06 14 days in review, SLA 5 (story 4) |
| Figure check | Share of figures in a letter found in its fact pack | every `%`, `$` and percentage-point figure looked up in the fact pack values | `lib/letter.ts` `checkFigures` | Letter | 14 of 14 for C05 |

## 4. Build it with CoCo

| Phase | Prompt | Done when |
|---|---|---|
| Understand | "Walk me through `sql/setup.sql` and the four app screens. Which objects feed each KPI?" | You can name the source view of each number on the Firm view |
| Deploy as-is | "Run `sql/setup.sql` in my account, start the app in Live mode and click through every screen." | The Live badge shows on every screen and the four stories appear |
| Map your data | "Map my holdings, prices, transactions, benchmark constituents and fee schedules to the `CORE` tables using the worksheet below. Propose views, don't change my tables." | `CORE` views return your positions for one test mandate |
| Adapt methods | "Change `ATTRIBUTION_DAILY` to my attribution method (for example, add a currency effect or geometric linking) and keep the linking residual on screen." | Attribution ties to your existing performance system for one quarter |
| Tighten governance | "Replace the six preview roles with my client entitlement table, and add a consumer account to one share." | A consumer account sees one client; the firm role sees all |
| Letter template | "Rewrite `letterPrompt` in `lib/letter.ts` to my firm's letter template and compliance wording; keep the fact-pack and figure-check rules." | Three drafts pass the figure check and compliance review |
| Validate | See section 6 | Every check passes |

## 5. Map your data

| Pack table / column | Meaning | Your source | Notes |
|---|---|---|---|
| `CLIENTS.client_id` | The entitlement key | Client master | Drives the row access policy |
| `MANDATES.mandate_id`, `benchmark_id`, `fee_schedule_id` | Account, its benchmark and fee schedule | Mandate / account master | One benchmark per mandate here |
| `MANDATE_GUIDELINES.limit_on`, `max_weight_pct` | Investment limits | Compliance system | Sector and single-issuer limits only |
| `HOLDINGS_DAILY.quantity`, `as_of_date` | End-of-day positions | Accounting / IBOR | One row per mandate, security and day |
| `PRICES_DAILY.close_price` | Valuation price | Pricing source | Same prices for portfolio and benchmark |
| `SECURITIES.sector`, `asset_class` | Classification for limits and attribution | Security master | Attribution groups by `sector` |
| `BENCHMARK_WEIGHTS.weight` | Index constituents | Index provider feed | Fixed weights here; use daily weights if you have them |
| `CASH_FLOWS.amount_usd`, `flow_date` | External contributions and withdrawals | Custody / accounting | Treated as end of day |
| `FEE_SCHEDULES` (`aum_from_musd`, `aum_to_musd`, `annual_bps`) | Contracted fee tiers | Contracts / billing | Quarter-end AUM basis |
| `FEE_INVOICES.billed_fee_usd` | What was invoiced | Billing system | Compared with the expected fee |
| `OPS.REPORT_STATUS` | Report workflow | Reporting workflow tool | Stage, entered time, SLA |

## 6. Validate

- **Returns:** for one mandate and quarter, compare `CLIENT.PERFORMANCE` with your official performance; differences above a few basis points usually come from flow timing or pricing.
- **Attribution:** check that sector effects sum to the arithmetic excess and that the residual against geometric excess is small.
- **Fees:** recompute two invoices by hand from the schedule and AUM basis; every `FEE_CHECK` exception should have a known cause.
- **Entitlements:** as each client role, `SELECT COUNT(DISTINCT client_id)` on every `CLIENT` view must return 1 (the Deliver screen does this live); as a consumer account, repeat through the share.
- **Questions:** ask the agent, as one client, about another client by name. It must not return that client's data.
- **Letters:** keep a person approving every letter. Test that a planted wrong figure fails the figure check before you rely on it.
