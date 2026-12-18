# Build guide: Workforce Intelligence

How this pack is put together, how its numbers are defined, and how to adapt it to your own HR data with Cortex Code (CoCo). To install and run it, see the [README](README.md). The synthetic data and its planted stories are described in [data/README.md](data/README.md).

## Outcome and users

HR business partners need trusted answers on headcount, attrition risk, and pay equity without waiting on a new report, and without seeing more than their role allows.

| User | Snowflake role | Decision they make in the app |
|---|---|---|
| HR business partner | `WI_HRBP_ROLE` | Which Operations teams need a retention conversation, and what to say |
| Compensation analyst | `WI_COMP_ROLE` | Which pay cells and below-band cohorts to adjust |
| CHRO | `WI_CHRO_ROLE` | Where company-wide attrition and pay-equity risk sits, in groups of 10 or more |

## Architecture

```mermaid
flowchart LR
  subgraph src [Source data]
    csv[Synthetic HR CSVs in this repo]
  end
  subgraph sf [Snowflake: WORKFORCE_INTEL_DB.HR]
    git[Git repository WI_REPO] --> base[Base tables]
    base --> ai[SURVEY_AI: AI_SENTIMENT and AI_CLASSIFY]
    base --> feat[EMPLOYEE_FEATURES dynamic table]
    feat --> model[ATTRITION_MODEL: ML Classification]
    model --> risk[EMPLOYEE_RISK]
    base --> pay[PAY_EQUITY_CELLS]
    base --> views[App views V_*]
    views --> sv[WORKFORCE_SV semantic view]
    sv --> agent[WORKFORCE_AGENT]
    pol[Masking, row access, aggregation policies] -.-> base
    pol -.-> risk
  end
  subgraph appLayer [App]
    data[lib/workforce-data.ts] --> mock[Sample: bundled JSON]
    data --> live[Live: app/api via snowflake-sdk, one connection per persona role]
  end
  csv --> git
  live --> views
  live --> agent
  live --> ai
```

| Snowflake capability | Where it's used |
|---|---|
| Git repository and stage | Loads the CSVs from this public repo, with no file upload |
| Masking policies | Round pay down to $10k and compa-ratio down to one decimal for the HRBP; show gender and ethnicity only to the compensation analyst and CHRO; mask small pay-equity cells |
| Row access policy | Limits the HRBP to the Operations business unit |
| Aggregation policies (Preview) | CHRO groups of 10 or more; no persona reads an individual risk score |
| Dynamic table, task, procedure | Weekly feature refresh and model retrain (task created suspended) |
| Snowflake ML Classification | Attrition model and feature importance |
| `AI_SENTIMENT`, `AI_CLASSIFY` | Survey sentiment and themes, computed once in setup |
| `AI_AGG`, `AI_COMPLETE` | Survey summaries, pay-cell explanations, team conversation plans |
| Semantic view and Cortex Agent | Plain-English questions on headcount, exits, and requisitions |

**Governance lives in Snowflake, not the app.** Policies sit on the base tables and key off `CURRENT_ROLE()`. Each one is an allowlist, so any role it doesn't name, including ACCOUNTADMIN, gets the most restricted result. The app opens one connection per persona role with secondary roles off, so every query, AI call, and agent question runs under that role's policies.

- **Pay can't be rebuilt from bands.** In a live test, compa-ratio × band midpoint was within $1k of true base for only 33 of 2,238 HRBP-visible employees (median error $7,800).
- **Model inputs aren't exposed.** `EMPLOYEE_FEATURES` refreshes as the owner role, so it holds every business unit's rows. No persona is granted `EMPLOYEE_FEATURES`, `V_TRAINING`, or `V_SCORING`.
- **No individual risk scores.** `RISK_MIN_GROUP` on `EMPLOYEE_RISK` requires groups of 3 or more for the HRBP and compensation analyst, and 10 for every other role, so the app's risk queries use only `COUNT`, `SUM`, and `AVG` with `GROUP BY`.
- **CHRO summaries.** The aggregation policy blocks `AI_AGG` over raw comments, so the CHRO's survey summary comes from aggregate counts through `AI_COMPLETE`.

## KPIs

| KPI | Definition | Formula | Source | Screen | On the synthetic data |
|---|---|---|---|---|---|
| Headcount | Active employees | `COUNT_IF(status = 'Active')` | `V_WORKFORCE`, `WORKFORCE_SV` | Overview | 11,983 active of 15,500 |
| Rolling 12-month attrition | Exits in the last 12 months over average monthly headcount in those months | `SUM(exits, 12 mo) / AVG(headcount, 12 mo) × 100` | `V_EXITS`, `V_MONTHS` | Overview | — |
| Voluntary exits | Terminations with type voluntary | `COUNT(*) WHERE termination_type = 'Voluntary'` | `V_EXITS` | Overview, Attrition risk | Payment Operations: 186 in the last six months, against 51 before (story 1) |
| Time to fill | Average days from opening to filling, for requisitions filled in the last 12 months | `AVG(DATEDIFF('day', opened_date, filled_date))` | `V_OPEN_REQS`, `WORKFORCE_SV` | Overview | — |
| Team attrition risk | Average modeled probability of voluntary exit for a team, with bands Low (<20%), Elevated (20–35%), High (≥35%) | `AVG(risk) GROUP BY team` | `EMPLOYEE_RISK` | Attrition risk | Client Service · Charlotte ranks first in Sample mode at 65% (story 3) |
| Adjusted pay gap | Women's pay relative to men's in a job family × level, controlling for tenure and latest rating | Log base and tenure demeaned by rating group; log pay regressed on tenure; gap = mean residual (women) − mean residual (men) | `PAY_EQUITY_CELLS` | Pay equity | Software Engineering L4: −6.2% (story 2) |
| Below band | Active employees paid under band minimum | `COUNT(*) WHERE base_salary < band_min` | `V_WORKFORCE` | Pay equity | Contact Center L1: 40 of 110 |
| Survey theme share | Share of a group's comments in each AI-assigned theme | `COUNT(theme) / COUNT(comments)` | `SURVEY_AI` | Voice of employee | Payment Operations, 2026-09: 62% about schedules in Sample mode, 58% live (story 1) |

Dashes mean the value isn't a planted story; read it in the app. Sample and Live counts match; model and AI outputs differ slightly, as [data/README.md](data/README.md) explains.

## Build it with CoCo

Open the cloned repository in Cortex Code and work through these phases. Each ends with a check.

1. **Understand the pack.** "Walk me through this repo: the Snowflake objects in `sql/setup.sql`, the policies, and how the app reads data in Sample and Live mode."
   Done when you can name which policy protects each sensitive column.
2. **Deploy it as-is.** Follow the README's Live mode steps, then: "Query `V_WORKFORCE` as each persona role and show me what each one sees."
   Done when all three personas match the Outcome table above.
3. **Map your data.** "Using the Map your data table in BUILD-GUIDE.md, map my HRIS tables to the pack's tables as views. Don't change any source objects. List the PII columns."
   Done when the views return rows with the pack's column names.
4. **Adapt the KPIs and screens.** "Change the attrition definition to voluntary exits only, update the SQL and the app, and show me the before and after."
   Done when the KPI table above matches your definitions.
5. **Tighten governance.** "Map our HR roles to the policies, set the minimum group size we use, and test every role against every policy."
   Done when each role sees only what your HR policy allows.
6. **Validate.** Run the checks below before anyone relies on it.

## Map your data

| Pack table.column | Meaning | Your source | Notes |
|---|---|---|---|
| `EMPLOYEES.employee_id`, `manager_id` | Worker and their manager | | Builds teams and spans of control |
| `EMPLOYEES.business_unit` | Unit used by the row access policy | | Every table carries it |
| `EMPLOYEES.job_family`, `job_level`, `location` | Job architecture | | Defines pay-equity cells |
| `EMPLOYEES.hire_date`, `termination_date`, `status` | Employment dates | | Drives headcount and attrition |
| `EMPLOYEES.gender`, `ethnicity` | Protected attributes | | Visible only to the compensation analyst and CHRO |
| `COMPENSATION.base_salary`, `band_min`, `band_mid`, `band_max` | Pay and band | | Rounded down for the HRBP; hidden from unlisted roles |
| `PERFORMANCE.cycle`, `rating` | Review ratings | | Used in the adjusted gap |
| `TERMINATIONS.termination_type`, `reason` | Exit details | | Voluntary flag drives the model label |
| `REQUISITIONS.opened_date`, `filled_date`, `status` | Hiring | | Time to fill and backlog |
| `ENGAGEMENT_SURVEY.engagement_score`, `comment` | Survey results | | Comments go through Cortex AI |

## Validate

- **Reconcile.** Compare headcount, 12-month attrition, and time to fill with your HR system's official report for the same month. Investigate any difference over a few percent before going further.
- **Check the guardrails.** As each role, try to read an individual risk score, a protected attribute, and another unit's rows. Each should fail or come back masked.
- **Review the model.** Check feature importance and test for bias and disparate impact before showing any scores. Never use them for decisions about individual employees.
- **Review the limitations.** Read the README's Known limitations and decide which ones matter for your rollout.
