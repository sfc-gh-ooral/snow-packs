# Build guide: CFO Intelligence

How the pack is built, how its numbers are defined, and how to adapt it to your own ledger with Cortex Code (CoCo). Commands, objects, cost and limitations are in the [README](README.md); the synthetic data and planted stories are in [data/README.md](data/README.md).

## 1. Outcome and users

Month-end packs are often assembled by hand from entity ledgers, FX spreadsheets and an intercompany tracker, so the CFO's number arrives late and the "why" arrives later. This pack keeps one governed consolidated model in Snowflake and puts the explanation next to the number.

| User | Uses | Decision |
|---|---|---|
| Group CFO | Consolidated, Outlook, Ask finance | Is the group on plan, and where to push |
| FP&A lead | Budget vs actual, Commentary | What to say about each variance this month |
| Entity controller | Same screens, limited to one entity | Fix bookings (for example an intercompany invoice) and explain local results |

## 2. Architecture

```mermaid
flowchart LR
  subgraph RAW[CFO_INTEL.RAW]
    GL[GL_BALANCES] & BUD[BUDGET] & FX[FX_RATES] & IC[INTERCOMPANY] & NII[NII_DRIVERS] & HC[HEADCOUNT]
  end
  subgraph FIN[CFO_INTEL.FIN: Dynamic Tables]
    GLT[GL_TRANSLATED] --> CONS[CONSOLIDATED]
    BT[BUDGET_TRANSLATED] --> BVA
    ICR[IC_RECON] --> EL[ELIMINATIONS] --> CONS --> BVA
    FC[RUN_DRIVER_FORECAST<br/>Snowpark] --> FD[FORECAST_DRIVER]
  end
  GL & FX --> GLT
  BUD & FX --> BT
  IC --> ICR
  NII --> FC
  subgraph APP[CFO_INTEL.APP: ENTITY_RAP on every view]
    PL[PL_LINES] & BS[BS_LINES] & ICM[IC_MATCHES] & RV[NII_RATE_VOLUME] & OL[OUTLOOK]
    SV[FINANCE_SV semantic view] --> AG[FINANCE_AGENT]
  end
  BVA --> PL & OL
  CONS --> BS
  ICR --> ICM
  FD --> OL
  PL & RV & ICM --> SV
  APP --> UI[Next.js app<br/>Sample or Live]
  PL --> AC[AI_COMPLETE commentary]
```

| Capability | Where | What it does |
|---|---|---|
| Dynamic Tables | `FIN.GL_TRANSLATED`, `BUDGET_TRANSLATED`, `IC_RECON`, `ELIMINATIONS`, `CONSOLIDATED`, `BVA` | Translation, intercompany matching, eliminations and budget versus actual, refreshed from the raw tables |
| Row access policy | `APP.ENTITY_RAP` on every APP view | `CFO_INTEL_ROLE` sees everything; other roles see the entities mapped to them in `ENTITY_ACCESS` |
| Snowpark Python | `FIN.RUN_DRIVER_FORECAST` | Writes November and December forecast lines |
| Semantic view | `APP.FINANCE_SV` | Facts, dimensions and metrics over P&L lines, NII drivers and intercompany matches |
| Cortex Agent + Cortex Analyst | `APP.FINANCE_AGENT` | Answers questions with SQL generated over `FINANCE_SV` |
| AI_COMPLETE | `lib/live-data.ts` (`commentary`) | Drafts the narrative from a fact pack built in `lib/facts.ts` |
| Git repository | `RAW.CFO_REPO` | Loads the CSVs at setup (setup only) |

**Governance.** The app opens one connection pool per persona role with secondary roles off. Every query and every agent call therefore runs as that role, and `ENTITY_RAP` filters rows by `ENTITY_ID`. The commentary's fact pack is built from those filtered rows, so the UK controller's draft only covers the UK bank. Intercompany matches are filtered on the buyer entity.

**Method notes.**
- Translation: P&L at the monthly average rate, balance sheet at the month-end rate, budget at the fixed budget rate. Constant currency means actuals at the budget rate.
- Eliminations post `LEAST(seller amount, buyer amount)` on both the revenue and the charge account. A difference over $1,000 is "Unreconciled" and stays in consolidated revenue.
- Signs: `SIGN` is +1 for revenue accounts and −1 for expense accounts; `SIGN × amount` sums to pre-tax income and `SIGN × (actual − budget)` is favorable when positive.

## 3. KPIs

| KPI | Definition | Formula | Source | Screen | On the synthetic data (Q3 2026) |
|---|---|---|---|---|---|
| Pre-tax income | Revenue minus expense and provision | `SUM(ACTUAL_SIGNED_USD)` | `APP.PL_LINES` | Consolidated | $337.4M vs $317.1M budget |
| Variance | Favorable (+) or unfavorable (−) to budget | `SUM(SIGN * (ACTUAL_USD - BUDGET_USD))` | `PL_LINES.VARIANCE_USD` | All | Non-interest expense −$18.2M (story 1) |
| Constant-currency variance | Variance with actuals at budget FX | `SUM(SIGN * (ACTUAL_USD_CC - BUDGET_USD))` | `PL_LINES.VARIANCE_CC_USD` | Consolidated, Budget vs actual | Europe revenue −$8.4M vs −$0.2M reported (story 4) |
| FX effect | Part of the variance from translation | `SUM(SIGN * (ACTUAL_USD - ACTUAL_USD_CC))` | `PL_LINES.FX_EFFECT_USD` | Budget vs actual | Europe revenue +$8.3M |
| Efficiency ratio | Non-interest expense over revenue | `-NIE_signed / (NII + non-interest income)` | Computed in `app/page.tsx` | Consolidated | 63.6% vs 64.0% budget |
| NII volume effect | NII variance from balances | `SIGN * (AVG_BALANCE - BUDGET_BALANCE) * BUDGET_RATE / 12`, at budget FX | `APP.NII_RATE_VOLUME` | Budget vs actual | US −$26.6M (story 3) |
| NII rate effect | NII variance from rates | `SIGN * (RATE - BUDGET_RATE) * AVG_BALANCE / 12`, at budget FX | `APP.NII_RATE_VOLUME` | Budget vs actual | US +$58.0M (story 3) |
| Unreconciled intercompany | Billed minus booked | `SELLER_AMOUNT - BUYER_AMOUNT` where over $1,000 | `APP.IC_MATCHES` | Consolidated | $1.8M, September (story 2) |
| FY outlook | Closed months plus driver forecast | `YTD_USD + FCST_USD` | `APP.OUTLOOK` | Outlook | Shown against FY budget and the Q2 reforecast |

The KPI tiles add up `PL_LINES` across all visible entities, including the Eliminations entity. Rate and volume effects are at budget FX, so they sum to the constant-currency NII variance, not the reported one.

## 4. Build it with CoCo

| Phase | Prompt | Done when |
|---|---|---|
| Understand | "Read sql/setup.sql and explain the consolidation pipeline from GL_BALANCES to PL_LINES. Don't change anything." | You can name where FX, eliminations and the policy apply |
| Deploy as is | "Run sql/setup.sql, then check that Q3 2026 pre-tax income in PL_LINES is 337.4M." | The quick check at the end of setup matches the app |
| Map your data | "Profile my GL extract table and propose a mapping to GL_BALANCES, CHART_OF_ACCOUNTS and COST_CENTERS. Show unmapped accounts." | Every account maps to a report line |
| Adapt KPIs and screens | "Add a 'Fee income ratio' KPI to the consolidated screen and a metric for it in FINANCE_SV." | New KPI shows in Sample and Live and the agent can answer it |
| Eliminations | "Add elimination rules for intercompany loans and interest from my IC table, then reconcile consolidated totals to my reported numbers." | Differences are listed and explained |
| Governance | "Map my controller roles to entities in ENTITY_ACCESS and prove each role sees only its entities, including through the agent." | Per-role counts match the mapping |
| Validate | "Compare last quarter's PL_LINES totals with my published results by entity and line. List anything over 0.1%." | No unexplained difference |

## 5. Map your data

| Pack table.column | Meaning | Your source | Notes |
|---|---|---|---|
| `GL_BALANCES.MONTH` | First day of the fiscal month | | Period-end balances for balance sheet accounts |
| `GL_BALANCES.ENTITY_ID` | Legal entity code | | Drives FX and the row access policy |
| `GL_BALANCES.COST_CENTER_ID` | Cost center | | Must exist in `COST_CENTERS` |
| `GL_BALANCES.ACCOUNT` | GL account | | Must exist in `CHART_OF_ACCOUNTS` |
| `GL_BALANCES.AMOUNT_LC` | Amount in local currency, natural sign (revenue and expense positive) | | Flip credit-negative ledgers |
| `CHART_OF_ACCOUNTS.ACCOUNT_TYPE`, `REPORT_LINE` | Type and P&L/balance sheet line | | Drives `SIGN` and grouping |
| `ENTITIES.CURRENCY` | Reporting currency | | Must exist in `FX_RATES` |
| `FX_RATES.AVG_RATE`, `END_RATE`, `BUDGET_RATE` | USD per unit | | One row per month and currency |
| `BUDGET.AMOUNT_LC` | Plan in local currency | | Same grain as the GL |
| `INTERCOMPANY.SELLER_AMOUNT`, `BUYER_AMOUNT` | Both sides of each billing | | Usually from the IC subledger |
| `NII_DRIVERS.AVG_BALANCE_M`, `RATE` and budget pair | Average balance and annual rate by product | | Needed for rate/volume and the forecast |
| `ENTITY_ACCESS.ROLE_NAME`, `ENTITY_ID` | Which role sees which entity | | Governs every APP view |

## 6. Validate

- Reconcile `PL_LINES` by entity, line and month to the ledger you trust, in local currency first (`GL_TRANSLATED.AMOUNT_LC`), then in USD.
- Check eliminations net to zero for matched billings, and that every "Unreconciled" row in `IC_MATCHES` is real.
- Confirm volume plus rate effects equal the constant-currency NII variance per entity.
- Test the policy: for each role in `ENTITY_ACCESS`, `SELECT DISTINCT ENTITY_ID FROM PL_LINES` returns only its entities, and the agent says it can't see others.
- Read every AI draft before it goes anywhere, and keep the figure check on.
