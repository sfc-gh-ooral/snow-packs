# Build guide: Complaints Intelligence

How this pack is put together, how its numbers are defined, and how to adapt it to your own complaint data with Cortex Code (CoCo). To install and run it, see the [README](README.md). The synthetic data and its planted stories are described in [data/README.md](data/README.md).

## Outcome and users

Complaint teams need every complaint classified the same way across calls, emails, branch notes, social posts, and regulator portals, so they can spot conduct-risk themes early and show that each complaint was resolved on time.

| User | Screen | Decision they make in the app |
|---|---|---|
| Complaints manager | Overview, Emerging themes | Which rising theme needs a root-cause issue, and which deadlines need more people this week |
| Complaints analyst | Complaint queue, Complaint detail | How to route, resolve, or link each complaint as a duplicate, and whether to use the AI response draft |
| Compliance | Regulatory view | Whether the regulator-style rollup and the activity log are ready to export |
| Anyone on the team | Ask the data | Quick answers on volumes, flags, and deadlines without writing SQL |

## Architecture

```mermaid
flowchart LR
  subgraph src [Source data]
    csv[Synthetic complaint CSVs in this repo]
  end
  subgraph sf [Snowflake: COMPLAINTS_INTEL_DEMO]
    git[Git repository SRC.CI_REPO] --> base[SRC.COMPLAINTS, TAXONOMY, REGULATOR_PRODUCTS]
    base --> ai[CI.COMPLAINT_AI dynamic table: AI_CLASSIFY, AI_SENTIMENT, AI_EMBED]
    ai --> dup[CI.DUPLICATE_PAIRS dynamic table]
    base --> v[CI.COMPLAINTS_V]
    ai --> v
    dup --> v
    wf[CI.CASE_UPDATES and workflow tables] --> v
    v --> tw[CI.THEME_WEEKLY]
    v --> sv[CI.COMPLAINTS_SV semantic view]
    sv --> agent[CI.COMPLAINTS_AGENT]
    caches[CI.REDACTIONS, THEME_INSIGHTS, RESPONSE_DRAFTS]
  end
  subgraph appLayer [App]
    data[lib/ci-data.ts] --> mock[Sample: lib/sample/data.json]
    data --> live[Live: app/api/data via lib/live-data.ts]
  end
  csv --> git
  live --> v
  live --> tw
  live --> agent
  live --> caches
```

| Snowflake capability | Where it's used |
|---|---|
| Git repository and `COPY FILES` | Loads the CSVs from this public repo, with no file upload |
| Dynamic tables (incremental) | `CI.COMPLAINT_AI` classifies each new complaint as it lands (`TARGET_LAG = '1 hour'`); `CI.DUPLICATE_PAIRS` finds repeats |
| `AI_CLASSIFY` | One subcategory from a 20-label taxonomy, and multi-label regulatory flags (UDAAP, Fair lending, Servicing) |
| `AI_SENTIMENT` | Overall sentiment per complaint |
| `AI_EMBED` and `VECTOR_COSINE_SIMILARITY` | Embeddings (`snowflake-arctic-embed-m-v1.5`) for duplicate detection |
| `AI_REDACT` | Masks PII on the complaint detail screen and in theme quotes, cached in `CI.REDACTIONS` |
| `AI_AGG` | Root-cause summary for a theme's peak week, cached in `CI.THEME_INSIGHTS` |
| `AI_COMPLETE` | Response draft from the masked text, saved in `CI.RESPONSE_DRAFTS` |
| Semantic view, Cortex Analyst, Cortex Agent | `CI.COMPLAINTS_SV` and `CI.COMPLAINTS_AGENT`, called with `SNOWFLAKE.CORTEX.DATA_AGENT_RUN` |

**Classify once, from immutable text.** `COMPLAINT_AI` reads only `complaint_text`, so status changes in the workflow tables never trigger re-classification. New complaints cost in proportion to their volume.

**People make every decision.** Routing, resolution, duplicate links, and issues are rows in `CI.CASE_UPDATES` and `CI.THEME_ISSUES`, with a required note. `COMPLAINTS_V` takes the latest update per complaint. Every action, and whether AI assisted it, lands in `CI.ACTIVITY_LOG` as evidence.

**A frozen business clock.** `CI.CONFIG` holds the as-of date (2026-11-16), the window start, the 15-day response window, and the duplicate threshold, so deadlines and aging read the same every run. Week 1 starts on the window start.

**Themes and duplicates.** A theme is AI subcategory × product, counted by week in `THEME_WEEKLY`. A theme's rise is `(this week − last week) / max(last week, 1)`, counted only in weeks with at least 40 complaints, and themes with fewer than 60 complaints in total are left out (`lib/build.ts`). A duplicate is a pair from the same customer, with the same AI subcategory, received within 14 days, with cosine similarity of at least 0.55.

**PII handling.** `AI_REDACT` masks text before people or the AI drafts see it. The raw text stays in `SRC.COMPLAINTS`, which the app role can read; there is no masking or row access policy in this pack. Restricting that table is part of the governance phase below.

## KPIs

| KPI | Definition | Formula | Source | Screen | On the synthetic data |
|---|---|---|---|---|---|
| Open complaints | Complaints not yet resolved | `COUNT_IF(is_open)` | `CI.COMPLAINTS_V`, `COMPLAINTS_SV` | Overview | — |
| High-risk share | Complaints with any regulatory flag | `COUNT_IF(high_risk) / COUNT(*)`, where `high_risk = ARRAY_SIZE(flags) > 0` | `CI.COMPLAINTS_V` | Overview (by channel) | — |
| On-time resolution rate | Resolved complaints closed by the due date | `COUNT_IF(resolved_on_time) / NULLIF(COUNT_IF(resolved_on_time IS NOT NULL), 0)` | `COMPLAINTS_SV` (`on_time_rate`) | Overview, Regulatory view | — |
| Overdue | Open complaints past their due date | `COUNT_IF(is_open AND days_to_due < 0)` | `COMPLAINTS_SV` (`overdue_count`) | Overview, Queue | — |
| Due in 3 days, share of open | Open complaints due in 0 to 3 days, over a theme's open complaints | `COUNT_IF(is_open AND days_to_due BETWEEN 0 AND 3) / NULLIF(COUNT_IF(is_open), 0)` | `CI.COMPLAINTS_V` | Overview | Escrow analysis or shortage · Mortgage: 66 open, 24% (story 3) |
| Theme week-over-week rise | Sharpest weekly rise for a subcategory × product | `(cur − prev) / max(prev, 1)`, weeks with 40+ complaints | `CI.THEME_WEEKLY`, `lib/build.ts` | Emerging themes | Overdraft or NSF fee · Deposits: 86 to 957 in week 3, about +1,010% (story 1) |
| Fair-lending flags | Complaints flagged for fair-lending review | `COUNT_IF(flag_fair_lending)` | `CI.COMPLAINTS_V` | Queue | 27 (story 2) |
| Likely duplicates | Complaints linked to an earlier one from the same customer | `COUNT_IF(duplicate_of IS NOT NULL)` | `CI.DUPLICATE_PAIRS`, `CI.COMPLAINTS_V` | Queue, Complaint detail | 55 (story 4) |

Dashes mean the value isn't a planted story; read it in the app. Sample mode plays back a captured live run; a fresh deploy recomputes the AI labels, so its counts can differ slightly.

## Build it with CoCo

Open the cloned repository in Cortex Code and work through these phases. Each ends with a check.

1. **Understand the pack.** "Walk me through this repo: the objects in `sql/setup.sql`, how `COMPLAINT_AI` and `DUPLICATE_PAIRS` are built, and how the app reads data in Sample and Live mode."
   Done when you can say which object each screen reads and where each AI function runs.
2. **Deploy it as-is.** Follow the README's Live mode steps, then: "Query `CI.COMPLAINTS_V` and check the KPIs in BUILD-GUIDE.md against the Overview screen."
   Done when the planted stories in the KPI table show up in Live mode.
3. **Map your data.** "Using the Map your data table in BUILD-GUIDE.md, create views over my complaint tables with the pack's column names. Don't change any source objects."
   Done when `SRC.COMPLAINTS` can be replaced by your view and `COMPLAINT_AI` refreshes on a sample of your rows.
4. **Adapt the taxonomy and KPIs.** "Replace the 20 labels in `COMPLAINT_AI` and the rows in `TAXONOMY` with my taxonomy, set our response windows by product, and compare the AI subcategory with my analysts' tags on 500 complaints."
   Done when agreement with your analysts is measured per category and the KPI table matches your definitions.
5. **Tighten governance.** "Restrict `SRC.COMPLAINTS` so analysts only read `AI_REDACT` output, add role-based access to the workflow tables, and test each role."
   Done when no analyst role can select raw complaint text.
6. **Validate.** Run the checks below before anyone relies on it.

## Map your data

| Pack table.column | Meaning | Your source | Notes |
|---|---|---|---|
| `COMPLAINTS.complaint_id`, `customer_id` | Complaint and the person who raised it | | `customer_id` drives duplicate detection |
| `COMPLAINTS.received_date`, `due_date` | Dates received and response due | | Due date drives deadlines, overdue, and on-time |
| `COMPLAINTS.channel` | Call, Email, Branch, Social, or Regulator portal | | Used in high-risk share by channel |
| `COMPLAINTS.product` | Product line | | Joins `REGULATOR_PRODUCTS`; half of each theme |
| `COMPLAINTS.complaint_text` | The complaint as received | | Contains PII; the only input to the AI functions |
| `COMPLAINTS.status`, `resolved_date`, `resolution` | Workflow state at load | | `CASE_UPDATES` overrides them |
| `TAXONOMY.subcategory`, `category`, `regulator_issue` | Internal taxonomy and regulator-style issue | | Labels must match the `AI_CLASSIFY` list |
| `REGULATOR_PRODUCTS.product`, `regulator_product` | Product mapping for the regulatory view | | One row per internal product |
| `CONFIG.as_of`, `due_days`, `duplicate_threshold` | Business date, response window, similarity floor | | Replace the frozen date with `CURRENT_DATE()` in production |

## Validate

- **Reconcile.** Compare open, overdue, and on-time resolution for one month with your complaints system's official report. Investigate any difference over a few percent before going further.
- **Check the classifier.** Sample complaints per category and compare `AI_CLASSIFY` output with analyst tags, especially regulatory flags; tune the label descriptions where they disagree.
- **Check the guardrails.** Confirm `AI_REDACT` masks names, account numbers, and contact details on your text, and that no analyst role can read `SRC.COMPLAINTS` directly.
- **Review the limitations.** Read the README's Known limitations and decide which ones matter for your rollout.
