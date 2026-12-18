# Build guide: Wealth Advisor Assistant

How this pack is put together, how its next best actions are defined, and how to adapt it to your own book-of-business data with Cortex Code (CoCo). To install and run it, see the [README](README.md). The synthetic data and its planted stories are described in [data/README.md](data/README.md).

## Outcome and users

Advisors start each day with too many signals across too many households. The app ranks a short list of next best actions, explains each one, and prepares the next client meeting, while each advisor sees only their own book.

| User | Snowflake role | Decision they make in the app |
|---|---|---|
| Advisor A | `WAA_ADVISOR_A` | Which five households to call today, and what to say in the meeting |
| Advisor B | `WAA_ADVISOR_B` | The same decisions, for a different book |
| Branch manager | `WAA_BRANCH_MGR` | Which advisors need coaching, and where branch AUM, flows, and drift are heading |
| Supervisor | `WAA_SUPERVISOR` | Whether AI prompts, responses, and advisor decisions meet supervision policy; no access to the book |

## Architecture

```mermaid
flowchart LR
  subgraph src [Source data]
    csv[Synthetic CSVs in this repo]
  end
  subgraph sf [Snowflake: WEALTH_ADVISOR_DEMO]
    git[Git repository WAA_REPO] --> base[BOOK base tables]
    base --> sent[NOTE_SENTIMENT: AI_SENTIMENT]
    base --> rules[Rule views V_HOUSEHOLD_METRICS and V_NEXT_BEST_ACTIONS]
    sent --> rules
    rules --> mat[Materialized outputs HOUSEHOLD_METRICS, NEXT_BEST_ACTIONS and more]
    mat --> sv[BOOK_SV semantic view]
    docs[PRODUCT_DOCS] --> search[PRODUCT_DOCS_SEARCH]
    sv --> agent[ADVISOR_COACH agent]
    search --> agent
    rap[Row access policies RAP_ADVISOR and RAP_HOUSEHOLD] -.-> base
    rap -.-> mat
    log[APP.AI_INTERACTION_LOG and ADVISOR_ACTIONS]
  end
  subgraph appLayer [App]
    data[lib/advisor-data.ts] --> mock[Sample: lib/mock-data.ts]
    data --> live[Live: lib/live-data.ts, one connection per persona role]
  end
  csv --> git
  live --> mat
  live --> agent
  live --> log
```

| Snowflake capability | Where it's used |
|---|---|
| Git repository and stage | Loads the CSVs from this public repo, with no file upload |
| Row access policies | `RAP_ADVISOR` and `RAP_HOUSEHOLD` limit every book table and output to the advisors mapped to the current role in `ADVISOR_SCOPE` |
| `AI_SENTIMENT` | Scores CRM notes since 2026-08-01, once in setup; feeds the attrition rule |
| Views and tables | Next-best-action rules as readable SQL, materialized into small policy-scoped tables |
| Semantic view and Cortex Analyst | `BOOK_SV` answers book questions for the coach |
| Cortex Search | `PRODUCT_DOCS_SEARCH` over firm playbooks and fictional product sheets only |
| Cortex Agent | `ADVISOR_COACH`, with `BookAnalyst` and `FirmPlaybooks` tools |
| `AI_COMPLETE` with Cortex Guard | Action explanations and meeting agendas, with `guardrails: TRUE` |
| AI Observability | Agent traces read by the supervisor through `GET_AI_OBSERVABILITY_EVENTS` |

**Isolation lives in Snowflake, not the app.** `ADVISOR_SCOPE` maps each persona role to advisor IDs; the branch manager maps to every BR01 advisor. `RAP_ADVISOR` filters tables with an `advisor_id`, and `RAP_HOUSEHOLD` filters the rest through a household-to-advisor lookup that no persona can read. The app opens one connection per persona role with secondary roles off, so every query, AI call, and agent question runs under that role.

- **The agent inherits the policies.** It runs as the caller, so Cortex Analyst only sees the caller's rows. Ask Advisor B about the Martinez household and the answer is "not in your book."
- **Search holds no client data.** Cortex Search answers with the owner's rights and doesn't apply the caller's policies, so it indexes only firm-wide content.
- **Rules, not a model.** The attrition score adds fixed points per signal, and every action rule is plain SQL in `V_NEXT_BEST_ACTIONS`. Expected impact is illustrative.
- **Materialized for speed.** The rule views recompute over every position, so setup copies them into small tables, each with `RAP_ADVISOR` attached. They are a snapshot until you rebuild them.
- **Supervision is append-only.** Persona roles can insert into `AI_INTERACTION_LOG` and `ADVISOR_ACTIONS` but can't read or change them; only the supervisor reads them.

## KPIs

| KPI | Definition | Formula | Source | Screen | On the synthetic data |
|---|---|---|---|---|---|
| Household AUM | Market value of all positions at the snapshot | `SUM(market_value)` by household | `HOUSEHOLD_METRICS`, `BOOK_SV` (`total_aum`) | Book overview, Client prep | Martinez Household: $4.2M (story 4) |
| Attrition score | Rules-based 0–100 score; action at 70 or more | `40·login_decline + 30·negative_note + 15·(net_flow_12m < 0) + 15·open_complaint` | `HOUSEHOLD_METRICS` | Morning brief | Martinez Household: 100/100 (story 4) |
| Single-stock concentration | Largest single stock as a share of household value; action at 20% or more | `ROUND(stock_mv / aum × 100, 2)`; impact `aum × (top_stock_pct − 10) / 100` | `HOUSEHOLD_METRICS`, `NEXT_BEST_ACTIONS` | Morning brief, Client prep | Okafor Household: 30% of $2.1M in NWRB (story 2) |
| Cash drag | Consecutive month-ends above 10% cash, ending at the snapshot; action at 6 or more | `COUNT_IF(month_end > last month with cash_pct <= 10)` | `HOUSEHOLD_METRICS` (`cash_months`) | Morning brief | 18 households for Advisor A (story 1) |
| RMD clients | Clients born in 1953 who hold an IRA | `COUNT(DISTINCT client_id) WHERE YEAR(birth_date) = 1953 AND account_type = 'IRA'` | `HOUSEHOLD_METRICS`, `CLIENT_PROFILES` | Morning brief, Coach | 9 for Advisor A, 4 for Advisor B, 22 households in BR01 (story 3) |
| Outgoing transfer | ACAT transfer out since 2026-10-01 | `MAX(-amount) WHERE txn_type = 'ACAT_OUT'` | `HOUSEHOLD_METRICS` (`acat_out_amount`) | Morning brief | Chen-Whitaker Household: $642K (story 5) |
| Model drift | Largest asset-class gap from the model; action above 10 points with no cash-drag flag | `MAX(ABS(class_mv / aum × 100 − target_pct))` | `HOUSEHOLD_METRICS` (`max_drift`) | Book overview, Client prep | — |
| 12-month net flow | Sum of transaction amounts over the 12 months | `SUM(amount)` by household | `HOUSEHOLD_METRICS` (`net_flow_12m`) | Book overview | — |
| Action impact | Illustrative dollar value of each next best action | AUM, transfer amount, cash value, or value above 10% by action type; `SUM(impact)` | `NEXT_BEST_ACTIONS`, `BOOK_SV` (`total_impact`) | Morning brief | — |

Dashes mean the value isn't a planted story; read it in the app. Sample and Live counts match; note sentiment comes from `AI_SENTIMENT` in Live mode, so borderline notes can differ, as [data/README.md](data/README.md) explains.

## Build it with CoCo

Open the cloned repository in Cortex Code and work through these phases. Each ends with a check.

1. **Understand the pack.** "Walk me through this repo: the objects in `sql/setup.sql`, the row access policies, the next-best-action rules, and how the app reads data in Sample and Live mode."
   Done when you can explain how `ADVISOR_SCOPE` decides which households a role sees.
2. **Deploy it as-is.** Follow the README's Live mode steps, then: "Count households in `BOOK.HOUSEHOLDS` and next best actions by type as each persona role."
   Done when each persona sees only its own book and Advisor A's actions match the KPI table above.
3. **Map your data.** "Using the Map your data table in BUILD-GUIDE.md, map my CRM and custodial tables to the pack's tables as views. Don't change any source objects. List the PII columns."
   Done when the views return rows with the pack's column names and `V_HOUSEHOLD_METRICS` builds.
4. **Adapt the KPIs and actions.** "Change the cash-drag threshold to 15%, add a held-away 401(k) rollover action, update `sql/setup.sql`, `scripts/generate-data.mjs`, and the app, and show me the before and after."
   Done when the KPI table above matches your firm's rules.
5. **Tighten governance.** "Replace `ADVISOR_SCOPE` role mapping with a user or identity-provider mapping, and test every persona against every book table, the agent, and the logs."
   Done when no role can see another advisor's households through any table, view, or coach answer.
6. **Validate.** Run the checks below before anyone relies on it.

## Map your data

| Pack table.column | Meaning | Your source | Notes |
|---|---|---|---|
| `HOUSEHOLDS.household_id`, `advisor_id`, `segment`, `model_id` | Household, owning advisor, segment, model | | `advisor_id` drives the row access policies |
| `ADVISORS.advisor_id`, `branch_id` | Advisor and branch | | Branch manager scope |
| `CLIENTS.client_id`, `household_id`, `birth_date` | Clients in each household | | Birth year drives the RMD rule; PII |
| `ACCOUNTS.account_id`, `client_id`, `account_type` | Accounts by type | | `IRA` drives the RMD rule |
| `POSITIONS.household_id`, `security_id`, `market_value` | Holdings at the snapshot | | AUM, concentration, drift |
| `SECURITIES.asset_class`, `is_single_stock` | Security classification | | Cash and single-stock flags |
| `MODEL_PORTFOLIOS.model_id`, `asset_class`, `target_pct` | Model targets | | Drift baseline |
| `CASH_BALANCES.month_end`, `cash_pct` | Month-end cash share | | Cash drag |
| `TRANSACTIONS.txn_date`, `txn_type`, `amount` | Money movement | | Net flow and `ACAT_OUT` |
| `CRM_NOTES.note_date`, `note_text` | Advisor notes | | Scored by `AI_SENTIMENT` |
| `SERVICE_CASES.status`, `category` | Service cases | | Open `Complaint` feeds attrition |
| `PORTAL_LOGINS.month_end`, `logins` | Monthly logins | | Login decline feeds attrition |

## Validate

- **Reconcile.** Compare household AUM, net flows, and RMD-age client counts with your custodian or CRM reports for the same date. Investigate any difference over a few percent before going further.
- **Check the guardrails.** As each persona, ask the coach and query the book for a household outside its scope; each should return nothing. Confirm the supervisor can read the logs but not the book.
- **Review the rules.** Have your supervision and compliance teams review every action rule and threshold. Next best actions are suggestions for advisor review, not investment or tax advice.
- **Review the limitations.** Read the README's Known limitations and decide which ones matter for your rollout.
