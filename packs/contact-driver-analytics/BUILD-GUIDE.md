# Build guide: Contact Driver Analytics

How this pack is put together, how its numbers are defined, and how to adapt it to your own contact-center data with Cortex Code (CoCo). To install and run it, see the [README](README.md). This pack has no separate `data/README.md`: the calls come from a seeded generator (`lib/synthetic.ts`, mirrored in [`sql/setup.sql`](sql/setup.sql)), and the planted story is summarized in the README's [story on this synthetic data set](README.md#story-on-this-synthetic-data-set).

## Outcome and users

Contact-center and line-of-business leaders need to see which call reasons are growing, which ones escalate, and how callers feel, without waiting for a monthly report or reading transcripts one by one.

| User | Screen | Decision they make in the app |
|---|---|---|
| Contact-center operations lead | KPI cards and trend, Call drill-down | Whether this week's volume, escalations, or handle time need staffing or coaching action |
| Line-of-business owner | Contact drivers | Which products, segments, and call reasons to fix upstream, for example fee disclosure |
| Customer experience leader | AI Insights | Which findings and recommendations to take to the executive team |

The app connects as one read-only role, `CONTACT_DRIVER_ROLE`; every screen sees the same data.

## Architecture

```mermaid
flowchart LR
  subgraph src [Source data]
    gen[Seeded generator lib/synthetic.ts]
    tmpl[10 fictional transcripts]
  end
  subgraph sf [Snowflake: CONTACT_DRIVER_EXAMPLE.ANALYTICS]
    gen --> calls[CALLS]
    tmpl --> tt[TRANSCRIPT_TEMPLATES]
    tt --> ai[TRANSCRIPT_AI: AI_COMPLETE (score, summary), AI_CLASSIFY]
    calls --> ct[CALL_TRANSCRIPTS]
    tt --> ct
    ai --> ct
    ct --> drv[V_CALL_DRIVER_ANALYSIS]
    ct --> trend[V_TREND_SUMMARY]
    ct --> ins[AI_COMPLETE executive summary]
  end
  subgraph appLayer [App]
    mode[lib/mode.ts] --> sample[Sample: lib/mock-source.ts and lib/sample-ai.ts]
    mode --> live[Live: app/api via lib/snowflake.ts]
  end
  live --> drv
  live --> trend
  live --> ct
  live --> ins
```

| Snowflake capability | Where it's used |
|---|---|
| SQL functions `SYN_XS`, `SYN_HASH`, `SYN_IDX` | Generate the same 2,857 calls as Sample mode from a deterministic hash |
| `AI_COMPLETE` (structured output) | `SENTIMENT_SCORE`, from -1 to 1, per transcript, computed once in setup |
| `AI_COMPLETE` | Two-sentence supervisor summary per transcript in setup (`llama3.3-70b`, temperature 0); executive summary, findings, and recommendations on demand on AI Insights, with a structured-output schema |
| `AI_CLASSIFY` | `AI_DRIVER` label from six driver categories, shown on each call for comparison |
| Views | Weekly totals by line of business, product, segment, and caller type, and the weekly trend |
| Least-privilege role | `CONTACT_DRIVER_ROLE` reads `CALL_TRANSCRIPTS` and the two views and has `SNOWFLAKE.CORTEX_USER` |

**Access is read-only.** The app opens one connection as `CONTACT_DRIVER_ROLE`. Request values reach SQL only as bind variables, and live errors are shown, never replaced by sample data.

**Enrichment happens once, per transcript.** Cortex scores, summarizes, and labels each of the 10 templates in `TRANSCRIPT_AI`, and `CALL_TRANSCRIPTS` joins those outputs onto every call that uses the template. To score real calls, apply the same functions to each call's transcript, ideally as a dynamic table so new calls are enriched incrementally.

**AI Insights sees totals, not transcripts.** The prompt holds aggregated counts, escalation rates, and sentiment by line of business and call reason for the chosen window. Windows (latest week, past month, past quarter) count back from the latest call date, not today. Weeks start on Monday.

**Sample and Live match.** Sample mode uses the Cortex outputs captured from a live run, so every count, rate, and score matches. If you re-run setup, `AI_COMPLETE` and `AI_CLASSIFY` may word a summary or pick a label slightly differently, and AI Insights text is scripted in Sample mode.

**Every AI output is labeled:** Sample AI response or Sample data in Sample mode, Powered by the function name in Live mode, with measured latency. In Sample mode, AI Insights waits 4 to 8 seconds and shows the same staged steps as the live path.

## KPIs

| KPI | Definition | Formula | Source | Screen | On the synthetic data |
|---|---|---|---|---|---|
| Calls | Calls handled in the period | `COUNT(*)` | `V_TREND_SUMMARY`, `V_CALL_DRIVER_ANALYSIS` | KPI cards and trend, Contact drivers | 2,857 over 13 weeks |
| Average sentiment | Mean AI_COMPLETE sentiment score, -1 to 1 | `AVG(SENTIMENT_SCORE)` | `V_TREND_SUMMARY`, `V_CALL_DRIVER_ANALYSIS` | KPI cards, Contact drivers | — |
| Escalations | Calls marked escalated | `COUNT_IF(ESCALATED)` | `V_TREND_SUMMARY`, `V_CALL_DRIVER_ANALYSIS` | KPI cards, Contact drivers | — |
| Escalation rate | Escalated share of calls | `COUNT_IF(ESCALATED) * 100 / COUNT(*)` | `V_TREND_SUMMARY`; by call reason from `CALL_TRANSCRIPTS` | KPI cards, AI Insights | Past month: Complaint 72.3%, Technical Support about 30% |
| Average duration | Mean call length | `AVG(DURATION_SECONDS)` | `V_TREND_SUMMARY`, `V_CALL_DRIVER_ANALYSIS` | KPI cards, Contact drivers | — |
| Resolution rate | Calls with disposition Resolved | `COUNT_IF(CALL_DISPOSITION = 'Resolved') * 100 / COUNT(*)` | `V_CALL_DRIVER_ANALYSIS` | Contact drivers | — |
| Call reason share | A call reason's share of calls in the window | `CALL_VOLUME / total calls × 100` by `CALL_REASON` | `CALL_TRANSCRIPTS` | AI Insights | Fee Question: 8.9% in the first week to 26.5% in the latest week, becoming the top driver |

Dashes mean the value isn't part of the story on this data; read it in the app. Both planted findings are described in the README's story section.

## Build it with CoCo

Open the cloned repository in Cortex Code and work through these phases. Each ends with a check.

1. **Understand the pack.** "Walk me through this repo: the tables, functions, and views in `sql/setup.sql`, where each Cortex function runs, and how the app reads data in Sample and Live mode."
   Done when you can say which object each screen reads and which Cortex outputs are computed in setup versus on demand.
2. **Deploy it as-is.** Follow the README's Live mode steps, then: "Query `V_TREND_SUMMARY` and the escalation rate by call reason for the past month as `CONTACT_DRIVER_ROLE`, and compare them with the KPI table in BUILD-GUIDE.md."
   Done when the live numbers match the table above.
3. **Map your data.** "Using the Map your data table in BUILD-GUIDE.md, build a view over my contact-center tables with the `CALL_TRANSCRIPTS` columns. Don't change any source objects, and list the columns that hold personal data."
   Done when the view returns rows with the pack's column names and the dashboard loads on it.
4. **Adapt the KPIs and screens.** "Score each call's transcript with `AI_COMPLETE` (sentiment score and summary) and `AI_CLASSIFY` as an incremental dynamic table, add a repeat-caller metric, and keep `lib/mock-source.ts` and `lib/snowflake.ts` in sync."
   Done when the KPI table above matches your definitions and Sample and Live agree.
5. **Tighten governance.** "Add a masking policy on `TRANSCRIPT` and any customer identifiers, a row access policy by line of business for our team roles, and test every role."
   Done when each role sees only its lines of business and no role outside the contact-center team reads raw transcripts.
6. **Validate.** Run the checks below before anyone relies on it.

## Map your data

| Pack table.column | Meaning | Your source | Notes |
|---|---|---|---|
| `CALL_TRANSCRIPTS.CALL_ID` | One row per call | | Primary key for the drill-down |
| `CALL_TRANSCRIPTS.CALL_DATE`, `CALL_TIME` | When the call started | | Weeks start Monday; windows count back from the latest date |
| `CALL_TRANSCRIPTS.DURATION_SECONDS` | Handle time | | Average duration |
| `CALL_TRANSCRIPTS.LINE_OF_BUSINESS`, `PRODUCT_CATEGORY`, `CUSTOMER_SEGMENT`, `CALLER_TYPE` | Driver dimensions | | Group-by columns in `V_CALL_DRIVER_ANALYSIS` |
| `CALL_TRANSCRIPTS.CALL_REASON` | Reason code from your system | | Drives the call reason share and escalation by reason |
| `CALL_TRANSCRIPTS.CALL_DISPOSITION` | How the call ended | | `'Resolved'` drives the resolution rate |
| `CALL_TRANSCRIPTS.ESCALATED` | Escalated flag, BOOLEAN | | Escalations and escalation rate |
| `CALL_TRANSCRIPTS.TRANSCRIPT` | Call text | | Input to every Cortex function; likely holds personal data |
| `CALL_TRANSCRIPTS.SENTIMENT_SCORE`, `AI_SUMMARY`, `AI_DRIVER` | Cortex outputs | | Computed from `TRANSCRIPT`, not mapped from a source |

## Validate

- **Reconcile.** Compare weekly calls, escalation rate, and average handle time with your workforce-management or telephony report for the same weeks. Investigate any difference over a few percent before going further.
- **Spot-check the AI.** Read 20 to 30 calls and compare `SENTIMENT_SCORE`, `AI_SUMMARY`, and `AI_DRIVER` with what a supervisor would say; check that summaries contain no personal details.
- **Check access.** As each role, try to read another line of business and a raw transcript. Each should fail or come back masked once you've added policies.
- **Review the limitations.** Read the README's Known limitations and decide which ones matter for your rollout.
