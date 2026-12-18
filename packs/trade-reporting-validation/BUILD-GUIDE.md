# Build guide: Regulatory Trade Reporting Validation (CAT and CAIS)

How this pack is put together, how its numbers are defined, and how to adapt it to your own order, execution, and customer data with Cortex Code (CoCo). To install and run it, see the [README](README.md). The synthetic data and its planted stories are described in [data/README.md](data/README.md).

## Outcome and users

Broker-dealer reporting teams find most errors only when the regulator rejects them, then work rejects one record at a time against a deadline. This pack runs pre-submission checks and a books-to-feed reconciliation in Snowflake, clusters rejects by root cause, and keeps evidence of every run and decision. Schemas, rules, and error codes are simplified and illustrative, not the official CAT or CAIS specifications.

| User | Screen | Decision they make in the app |
|---|---|---|
| Reporting manager | Submission health, Anomaly monitor | Whether the latest file is healthy, and which repairs to prioritize before the oldest deadline |
| Reporting analyst | Pre-submission checks, Order timeline, Reject workbench | What broke, which system and desk caused it, and how to repair the cluster |
| Reporting analyst | CAIS customers | Whether conflicting account records are one customer, and which canonical record to approve |
| Compliance and audit | Evidence | Whether each check run and human decision is recorded, with rule versions and query IDs |

## Architecture

```mermaid
flowchart LR
  subgraph src [Source data]
    csv[Synthetic CSVs in this repo]
  end
  subgraph sf [Snowflake: TRADE_REPORTING_DEMO]
    git[Git repository SRC.TRV_REPO] --> books[SRC: ORDERS, EXECUTIONS, ORDER_EVENTS, CAT and CAIS feedback, CUSTOMER_RECORDS]
    books --> cf[CHECK_FAILURES dynamic table]
    books --> recon[BOOKS_RECON dynamic table]
    cf --> stats[DAILY_STATS dynamic table]
    rules[RPT.RULES] --> run[RUN_CHECKS procedure]
    cf --> run
    dmf[NULL_COUNT and DUPLICATE_COUNT DMFs] --> run
    run --> log[RUN_LOG]
    stats --> model[VOLUME_MODEL anomaly detection]
    faq[SPEC_FAQ] --> search[SPEC_FAQ_SEARCH]
    wf[REPAIRS, CANONICAL_CUSTOMERS, APPROVAL_LOG]
  end
  subgraph appLayer [App]
    data[lib/trv-data.ts] --> mock[Sample: lib/sample/data.json]
    data --> live[Live: lib/live-data.ts via snowflake-sdk as TRV_DEMO_ROLE]
  end
  csv --> git
  live --> cf
  live --> recon
  live --> stats
  live --> model
  live --> search
  live --> log
  live --> wf
```

| Snowflake capability | Where it's used |
|---|---|
| Git repository and `COPY FILES` | Loads the CSVs from this public repo, with no file upload |
| Dynamic tables | `CHECK_FAILURES` (one row per failing record), `BOOKS_RECON` (books to feed), `DAILY_STATS` (events, failures, rejects per system) |
| Window functions | R-SEQ-02 sequence check (`MAX ... OVER`, `LAG`) inside `CHECK_FAILURES` |
| Data metric functions | `NULL_COUNT` and `DUPLICATE_COUNT` scheduled on `ORDER_EVENTS` and called per trade date by `RUN_CHECKS` (R-DQ-06, R-DQ-07) |
| Stored procedure | `RUN_CHECKS` logs counts, rule versions, and query IDs per trade date to `RUN_LOG` |
| `SNOWFLAKE.ML.ANOMALY_DETECTION` | `VOLUME_MODEL`, trained on June to September daily counts and run on October |
| Cortex Search and `AI_COMPLETE` | `SPEC_FAQ_SEARCH` finds FAQ excerpts for an error code; `AI_COMPLETE` explains the cluster and suggests a repair |
| `AI_SIMILARITY` | Matches CAIS customer records across accounts |

**Rules as SQL, versioned.** Each check is a branch of `CHECK_FAILURES`, and `RULES` holds its ID, version, severity, and error code. `RUN_CHECKS` reads the dynamic table for one trade date, records the records checked and failures per rule, and calls the data metric functions on a snapshot of that day's feed. The Evidence screen reads `RUN_LOG` and `APPROVAL_LOG`.

**Why window functions.** `MATCH_RECOGNIZE` suits order lifecycle checks, but it isn't supported in a dynamic table definition, so R-SEQ-02 flags any event stamped before the order's NEW event using `MAX(...) OVER (PARTITION BY order_id)`.

**Clusters and deadlines.** The app groups regulator feedback by error code, source system, and desk, and marks a reject as caught when the same event is in `CHECK_FAILURES`. Repairs are due at 08:00 ET on the third trading day after the trade date (illustrative; weekdays only). Deadlines count from a frozen business clock in `RPT.CONFIG`.

**People decide.** The app connects as one role, `TRV_DEMO_ROLE`, with bind variables for every statement. AI explanations and canonical-record proposals are suggestions: a person assigns, repairs, or approves, and each action lands in `APPROVAL_LOG` with whether AI assisted. There is no per-user row access or masking in this pack.

## KPIs

| KPI | Definition | Formula | Source | Screen | On the synthetic data |
|---|---|---|---|---|---|
| Events reported | Feed events on the latest trade date, excluding the firm's ATS | `SUM(events)` | `DAILY_STATS` | Submission health | 542 on October 29 |
| Check failures | Records failing a pre-submission rule | `SUM(check_failures)` | `CHECK_FAILURES`, `DAILY_STATS` | Submission health, Pre-submission checks | 38 on October 29 |
| Regulator rejects | Feedback records for the trade date | `SUM(rejects)` | `CAT_FEEDBACK`, `DAILY_STATS` | Submission health | 38 on October 29; LNK-01 cluster on ALGO-X, Program Trading: 30 across October 28 and 29 (story 1) |
| Caught before submission | Rejects whose event a check had already flagged | `COUNT` of rejects with `EXISTS` in `CHECK_FAILURES` over all rejects for the date | `CAT_FEEDBACK`, `CHECK_FAILURES` | Submission health, Reject workbench | 38 of 38 on October 29 |
| Repair backlog | CAT and CAIS rejects not yet repaired | `COUNT` where `status <> 'Repaired'` | `REPAIRS` | Submission health | 68 |
| Oldest repair deadline | Due time for the oldest open trade date | Third trading day after trade date, 08:00 ET | `REPAIRS`, `CONFIG` | Submission health | October 28 rejects due November 2, 08:00 (15 open) |
| Missing from CAT | Book executions with no EXECUTE event | `COUNT(*) - COUNT(e.event_id)` | `BOOKS_RECON` | Pre-submission checks | 12 on October 22, MANUAL (story 3) |
| Volume anomaly | Day outside the model's 99% prediction interval | `DETECT_ANOMALIES` with `prediction_interval = 0.99` | `VOLUME_MODEL`, `DAILY_STATS` | Anomaly monitor | October 16 flagged on every system's events (story 5) |
| Customer match score | Similarity of two customer records sharing the tax ID's last four digits | `ROUND(AI_SIMILARITY(name, dob, address, city, state, postal code text), 3)`; proposed match at 0.85 or more | `CUSTOMER_RECORDS` | CAIS customers | Two candidate records score 0.977 and 0.956 (story 4) |

Values come from the bundled Sample snapshot, captured from a live run. AI explanations and similarity scores can differ slightly in Live mode. Story 2 (clock drift on OMS-B) is described in [data/README.md](data/README.md).

## Build it with CoCo

Open the cloned repository in Cortex Code and work through these phases. Each ends with a check.

1. **Understand the pack.** "Walk me through this repo: each rule in `CHECK_FAILURES`, how `RUN_CHECKS` builds evidence, and how the app reads data in Sample and Live mode."
   Done when you can name the rule and table behind each KPI above.
2. **Deploy it as-is.** Follow the README's Live mode steps, then: "Show check failures and rejects by error code for October 28 and 29, and the books-to-CAT gap by day."
   Done when the values match the KPI table above.
3. **Map your data.** "Using the Map your data table in BUILD-GUIDE.md, map my OMS event, execution, and customer tables to the `SRC` tables as views, and list the fields I can't map. Don't change any source objects."
   Done when the views return rows with the pack's column names.
4. **Adapt the rules and screens.** "Add a rule to `CHECK_FAILURES` and `RULES` for late reporting by event type, include it in `RUN_CHECKS`, and set the repair deadline to our policy."
   Done when the KPI table above matches your rules and deadlines.
5. **Tighten governance.** "Split `TRV_DEMO_ROLE` into an owner role and a least-privilege app role, and add masking on customer name, date of birth, and tax ID for roles that don't need them."
   Done when each role sees only the customer fields it needs, and every decision still lands in `APPROVAL_LOG`.
6. **Validate.** Run the checks below before anyone relies on it.

## Map your data

| Pack table.column | Meaning | Your source | Notes |
|---|---|---|---|
| `ORDER_EVENTS.event_id`, `order_id`, `event_type`, `step_seq`, `event_ts` | Reportable order events | | `event_ts` needs millisecond precision for R-SEQ-02 |
| `ORDER_EVENTS.source_system`, `desk` | Origin of the event | | Clusters rejects by root cause |
| `ORDER_EVENTS.destination`, `routed_order_id` | Route details | | R-LNK-01 matches routes to the ATS's DEST_NEW event |
| `ORDER_EVENTS.side`, `quantity`, `symbol`, `exec_ref` | Order fields | | R-FLD-03 domains; `exec_ref` links to executions |
| `ORDER_EVENTS.firm_designated_id` | Account identifier on the event | | Null count is R-DQ-06 |
| `EXECUTIONS.execution_id`, `trade_date`, `source_system` | Fills in the books | | Books-to-CAT reconciliation, R-CMP-05 |
| `CAT_FEEDBACK.event_id`, `error_code`, `trade_date` | Regulator rejects | | Joined to events for clustering |
| `CUSTOMER_RECORDS.customer_id`, `name`, `dob`, `tin_last4`, `address`, `postal_code` | Customer identity per account | | Sensitive; `tin_last4` is the blocking key |
| `CUSTOMER_RECORDS.large_trader_id` | Large trader identifier | | Drives CA-11 |
| `ACCOUNTS.account_type`, `open_date` | Account attributes | | Ties go to the most recently opened account |
| `DAILY_STATS_HISTORY.trade_date`, `source_system`, `events`, `rejects` | Training history | | At least a few months per system |

## Validate

- **Reconcile.** Compare one week of check failures and rejects with your current submission reports and regulator feedback. Investigate any reject that the checks didn't catch.
- **Check the reconciliation.** Pick a day with a known missing execution and confirm `BOOKS_RECON` and R-CMP-05 both find it.
- **Check the guardrails.** Confirm no AI suggestion changes a record without an approval, and that each approval appears in `APPROVAL_LOG` with the right actor.
- **Review the limitations.** Read the README's Known limitations, including the simplified rules and the illustrative deadline, and decide which ones matter for your rollout.
