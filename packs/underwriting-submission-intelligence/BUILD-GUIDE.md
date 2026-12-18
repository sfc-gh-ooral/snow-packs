# Build guide: Underwriting Submission Intelligence

How this pack is put together, how its fit score and checks are defined, and how to adapt it to your own submissions and appetite guide with Cortex Code (CoCo). To install and run it, see the [README](README.md). The synthetic data and its planted stories are described in [data/README.md](data/README.md).

## Outcome and users

Commercial property desks often work broker submissions first in, first out, so a clean, in-appetite risk can wait behind incomplete or out-of-appetite ones. This pack extracts each submission, checks appetite and completeness, measures coastal accumulation, and ranks the queue by fit, while the underwriter makes every call.

| User | Screen | Decision they make in the app |
|---|---|---|
| Underwriter | Docket, Submission file | Which submission to work next, and whether to request info, decline, or move to quote |
| Portfolio or cat manager | Portfolio fit | Whether a submission's coastal locations add too much accumulation |
| Underwriting manager | Ask | Where the pipeline stands by class, state, broker, and TIV |

## Architecture

```mermaid
flowchart LR
  subgraph sf [Snowflake: UNDERWRITING_SUBMISSION_DEMO.UW]
    repo[QUORVANE_REPO Git clone] --> csv[SUBMISSIONS, SOV_LOCATIONS, BROKERS, APPETITE_GUIDE, PORTFOLIO_EXPOSURE, COASTLINE_POINTS, CONFIG]
    repo --> pdfs[SUBMISSION_DOCS stage]
    pdfs --> docai[DOC_TEXT, APP_EXTRACT, LOSS_EXTRACT]
    docai --> cls[CLASS_PREDICTIONS]
    docai --> loss[LOSS_RUNS view]
    csv --> geo[LOCATION_EXPOSURE and PORTFOLIO_CELLS]
    csv --> scores[SUBMISSION_SCORES view]
    cls --> scores
    loss --> scores
    geo --> scores
    csv --> search[APPETITE_SEARCH Cortex Search]
    scores --> sv[SUBMISSIONS_SV semantic view]
    sv --> agent[SUBMISSION_ASSISTANT agent]
    search --> agent
    app[APP.DECISIONS, APP.AI_DRAFTS]
  end
  subgraph appLayer [App]
    types[lib/types.ts] --> mock[lib/mock-data.ts: captured results]
    types --> live[lib/live-data.ts via app/api as QUORVANE_DEMO_ROLE]
  end
  live --> scores
  live --> geo
  live --> search
  live --> agent
  live --> ai[AI_COMPLETE memos and broker emails]
  live --> app
```

| Snowflake capability | Where it's used |
|---|---|
| `AI_PARSE_DOCUMENT` (OCR mode) | Text of each application page, in `DOC_TEXT` and on **Re-check** |
| `AI_EXTRACT` | Application fields with `citation => TRUE` for highlight boxes; loss-run tables as rows |
| `AI_CLASSIFY` | The governing class code from the operations description, so a hazardous side activity wins over the declared class |
| Geospatial functions | `ST_DISTANCE` to the coastline, `ST_DWITHIN` for portfolio TIV within 25 km, `H3_LATLNG_TO_CELL` for the exposure map |
| Cortex Search | `APPETITE_SEARCH` returns the guide passages behind each appetite check |
| Semantic view, Cortex Analyst, Cortex Agents | `SUBMISSIONS_SV` and `SUBMISSION_ASSISTANT` answer pipeline questions with the SQL that ran |
| `AI_COMPLETE` | Underwriting memo and broker email drafts, each saved to `APP.AI_DRAFTS` with prompt, model, and sources |
| Least-privilege role | Everything after the first block of setup runs as `QUORVANE_DEMO_ROLE`, with key-pair authentication and bind variables |

**Rules in SQL.** Appetite, completeness, loss totals, and coastal exposure are computed in `SUBMISSION_SCORES`, and each reason is listed in `appetite_reasons`. AI reads the documents and drafts text; it doesn't set the score.

**A frozen business date.** `CONFIG.business_date` is 2026-11-18, so days waiting and "this month" are stable. Replace it with `CURRENT_DATE()` when you adapt the pack.

**Snapshot extraction.** Document AI runs once in setup. **Re-check** re-runs it on one file and compares the result with what setup stored; new documents need the extraction statements re-run, or a stream and task you add.

**People decide.** Requests for information, declines, and moves to quote are rows in `APP.DECISIONS`. Nothing is sent to a broker.

## KPIs

| KPI | Definition | Formula | Source | Screen | On the synthetic data |
|---|---|---|---|---|---|
| Fit score | Points out of 100 ranking open submissions | `pts_appetite + pts_completeness + pts_broker + pts_loss + pts_concentration`; capped at 15 when appetite is `OUT` | `SUBMISSION_SCORES.fit_score` | Docket | SUB-1004: #1 by fit score, #130 first in, first out (story 4) |
| Appetite | In, refer, or out of appetite | `OUT` if the class is out; `REFER` if the class needs referral, any location is coastal, the state is LA, TIV exceeds the class maximum, five-year incurred is over $250K, or more than one claim is open | `SUBMISSION_SCORES.appetite` | Docket, Submission file | SUB-1002: classified `FIRE`, out of appetite (story 2) |
| Appetite points | Score for appetite | 35 in, 18 refer, 0 out | `pts_appetite` | Docket | — |
| Completeness | Share of application, statement of values, and five years of loss runs present | `20 × (3 − missing items) / 3` | `pts_completeness`, `missing_items` | Docket, Submission file | SUB-1001: missing loss runs (story 1) |
| Broker value | Broker tier plus hit ratio | Top 15, Core 9, Emerging 4, plus `hit_ratio × 10` | `pts_broker` | Docket | — |
| Loss history | Points for five-year incurred losses | `15 × (1 − LEAST(1, incurred_5y / 250000))`; 0 if loss runs are missing | `pts_loss` | Docket | — |
| Concentration | Points for coastal TIV added | `10 × (1 − LEAST(1, coastal_tiv / 40000000))` | `pts_concentration` | Docket, Portfolio fit | — |
| Coastal location | A location within 16 km of the coast in FL, TX, or LA | `km_to_coast <= 16 AND state IN ('FL', 'TX', 'LA')` | `LOCATION_EXPOSURE.is_coastal` | Portfolio fit | SUB-1003: 4 of 5 hotels ($43.9M of $52.5M TIV) within 16 km (story 3) |
| Coastal share before and after | Portfolio coastal TIV over total TIV, without and with the submission | `coastal_tiv / portfolio_tiv`, then adding the submission's coastal TIV and total TIV | `PORTFOLIO_EXPOSURE`, `LOCATION_EXPOSURE` via `lib/live-data.ts` | Portfolio fit | — |
| Average fit score | Mean fit score in a slice | `AVG(sc.fit_score)` | `SUBMISSIONS_SV.avg_fit_score` | Ask | — |

Dashes mean the value isn't a planted story; read it in the app. The weights are illustrative, not a rating or pricing model.

## Build it with CoCo

Open the cloned repository in Cortex Code and work through these phases. Each ends with a check.

1. **Understand the pack.** "Walk me through `SUBMISSION_SCORES`, `LOCATION_EXPOSURE`, and `SUBMISSIONS_SV`: each rule and score part, which extraction output it reads, and which screen shows it."
   Done when you can explain SUB-1004's score part by part.
2. **Deploy it as-is.** Follow the README's Live mode steps, then: "Open the four story submissions in Live mode and compare the score, appetite reasons, and missing items with Sample mode."
   Done when the four stories show the results in the KPI table.
3. **Map your data.** "Using the Map your data table in BUILD-GUIDE.md, create read-only views over my submission, SOV, broker, and in-force exposure tables with the pack's column names, and stage 30 of my submission PDFs."
   Done when `SUBMISSION_SCORES` returns one row per open submission.
4. **Adapt extraction and appetite.** "Load my appetite guide into `APPETITE_GUIDE` with our class codes, update the `AI_CLASSIFY` labels to match, and measure extraction accuracy on my keyed sample the way `LOSS_RUNS_KEYED` does."
   Done when classes and extracted fields match your keyed answers at a rate your team accepts.
5. **Adapt the score.** "Reweight the fit score toward our target classes and our coastal zones, show me the SQL before you deploy it, and add verified queries to `SUBMISSIONS_SV`."
   Done when underwriters agree with the ranking on a recent week of submissions.
6. **Validate.** Run the checks below before anyone relies on it.

## Map your data

| Pack table.column | Meaning | Your source | Notes |
|---|---|---|---|
| `SUBMISSIONS.submission_id`, `broker_id`, `received_at`, `status` | Submission and when it arrived | | Only `New` submissions are scored |
| `SUBMISSIONS.insured_name`, `mailing_state`, `declared_class`, `operations_description`, `total_tiv` | Risk details | | Operations text drives the class |
| `SUBMISSIONS.has_application`, `has_sov`, `has_loss_runs` | Documents received | | `Y` or `N`; completeness |
| `SOV_LOCATIONS.submission_id`, `loc_no`, `state`, `latitude`, `longitude`, `tiv` | Schedule of values | | Needs geocoded locations |
| `BROKERS.broker_id`, `tier`, `hit_ratio` | Broker relationship | | Tiers `Top`, `Core`, `Emerging` |
| `APPETITE_GUIDE.class_code`, `rule_type`, `appetite`, `max_tiv`, `guidance_text` | Appetite rules | | `rule_type = 'CLASS'` rows set class appetite |
| `PORTFOLIO_EXPOSURE.policy_id`, `state`, `latitude`, `longitude`, `tiv` | In-force locations | | Accumulation and coastal share |
| `COASTLINE_POINTS.latitude`, `longitude` | Coastline | | Swap for your own zone geometry |
| `CONFIG.business_date` | As-of date | | Replace with `CURRENT_DATE()` |

## Validate

- **Reconcile extraction.** Key a sample of your own submissions and compare insured, TIV, class, and loss-run rows with `APP_EXTRACT`, `LOSS_RUNS`, and `CLASS_PREDICTIONS`.
- **Check the ranking.** Have underwriters rank a recent week by hand and compare with the fit score; tune the weights until disagreements are explainable.
- **Check access.** Confirm the app's role writes only to `APP.DECISIONS` and `APP.AI_DRAFTS`, and add row access policies if underwriters should see only their territory.
- **Review the limitations.** Read the README's Known limitations, especially that the documents are clean synthetic layouts and extraction runs once at setup.
