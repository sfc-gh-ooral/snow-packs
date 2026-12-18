# Build guide: Loss Triangle Analysis

How this pack is put together, how its numbers are defined, and how to adapt it to your own claims data with Cortex Code (CoCo). To install and run it, see the [README](README.md). This pack has no separate `data/README.md`: the synthetic triangles are loaded by [`sql/setup.sql`](sql/setup.sql), bundled identically in `lib/data.ts` for Sample mode, and summarized in the README's [story on this synthetic data set](README.md#story-on-this-synthetic-data-set).

## Outcome and users

P&C reserving teams need to see unusual loss development before quarter-close, and to check that factor selections are applied the same way across segments, without rebuilding triangles in spreadsheets.

| User | Screen | Decision they make in the app |
|---|---|---|
| Reserving actuary | Dashboard, Triangle Explorer | Which link ratios and accident years need a closer look before selecting factors |
| Reserving manager | Dashboard, Consistency Test | Whether the movement from prior carried ultimates is explained, and whether one set of selection rules holds across segments |
| Pricing or product analyst | Segment Analysis, AI Agent | How coverages and vehicle tiers develop differently, and what to ask the reserving team |

The app connects as one read-only role, `LOSS_TRIANGLE_ROLE`; every screen sees the same data.

## Architecture

```mermaid
flowchart LR
  subgraph src [Source data]
    seed[Synthetic seed rows in sql/setup.sql]
  end
  subgraph sf [Snowflake: LOSS_TRIANGLE_EXAMPLE.LOSS_TRIANGLES]
    seed --> base[PAID_LOSS_TRIANGLES, SELECTED_FACTORS, TAIL_FACTORS, PRIOR_ULTIMATES]
    base --> lr[V_LINK_RATIOS]
    base --> cdf[V_CDFS]
    cdf --> ult[V_ULTIMATES]
    ult --> kpi[V_PORTFOLIO_KPIS]
    ult --> wf[V_RESERVE_WATERFALL]
    lr --> anom[V_ANOMALIES]
    base --> sv[LOSS_TRIANGLE_SV semantic view]
    ult --> sv
    anom --> sv
    sv --> agent[LOSS_TRIANGLE_AGENT]
    lr --> ai[AI_COMPLETE segment insights]
  end
  subgraph appLayer [App]
    mode[lib/mode.ts] --> sample[Sample: lib/data.ts and scripted answers]
    mode --> live[Live: app/api via lib/snowflake.ts]
  end
  live --> kpi
  live --> wf
  live --> anom
  live --> base
  live --> agent
  live --> ai
```

| Snowflake capability | Where it's used |
|---|---|
| Tables and views | The whole chain-ladder calculation, readable as SQL: link ratios, averages, CDFs, ultimates, IBNR, the reserve bridge, and the anomaly rule |
| Recursive CTE | `V_CDFS` builds each CDF from the tail factor backwards through the selected LDFs |
| Semantic view | `LOSS_TRIANGLE_SV` describes paid losses, ultimates, and anomaly flags for Cortex Analyst |
| Cortex Agent and Cortex Analyst | `LOSS_TRIANGLE_AGENT` answers plain-English questions on the AI Agent screen |
| `AI_COMPLETE` with structured output | Three segment insights on Segment Analysis, from facts read out of the views; model and prompt are bind variables, temperature 0 |
| Least-privilege role | `LOSS_TRIANGLE_ROLE` has read-only grants plus `SNOWFLAKE.CORTEX_USER` |

**Access is read-only.** The app opens one connection as `LOSS_TRIANGLE_ROLE`, which can select from the tables, views, and semantic view and use the agent, but can't change anything. Every user-supplied value is a bind variable, and live calls never fall back to sample data.

**Chain-ladder method.** Link ratios are cumulative paid at age *n*+12 over age *n* for the same accident year. `V_LINK_RATIOS` also computes volume-weighted and simple 3- and 5-year averages over the most recent accident years. The selected LDFs and tail factors are fixed inputs in `SELECTED_FACTORS` and `TAIL_FACTORS`; the views don't select factors. The CDF at an age is the product of the selected LDFs from that age onward times the tail. Ultimate is the latest diagonal times its CDF.

**Portfolio totals use the overall triangles.** Collision Tier 1 and Tier 2 split collision overall, so `V_PORTFOLIO_KPIS` and `V_RESERVE_WATERFALL` add only the three `segment = 'overall'` triangles to avoid double counting.

**The anomaly flag is a rule, not a model.** `V_ANOMALIES` compares each link ratio with the mean and sample standard deviation (`STDDEV`) of all link ratios for the same triangle and development period. `lib/anomalies.ts` applies the same rule in Sample mode.

**The Consistency Test runs in the browser.** It applies one rule set (averaging method by development stage, an optional first-period exclusion, and a tail) to every triangle loaded from Snowflake and compares the result with prior carried ultimates. It writes nothing back.

## KPIs

| KPI | Definition | Formula | Source | Screen | On the synthetic data |
|---|---|---|---|---|---|
| Reported paid | Latest cumulative paid per accident year, summed over the overall triangles | `SUM(MAX_BY(cumulative_paid, dev_month))` | `V_ULTIMATES`, `V_PORTFOLIO_KPIS` | Dashboard | $3,320.3M |
| Link ratio | Development from one age to the next for an accident year | `paid_to / NULLIF(paid_from, 0)` | `V_LINK_RATIOS` | Triangle Explorer | — |
| Volume-weighted 3-year average | Link ratio over the three most recent accident years, weighted by paid | `SUM(paid_to) / SUM(paid_from)` where `recency_rank <= 3` | `V_LINK_RATIOS` | Triangle Explorer | — |
| CDF to ultimate | Cumulative development from an age to ultimate | `tail_factor × ∏ selected_ldf` from that age onward | `V_CDFS` | Triangle Explorer | — |
| Ultimate | Projected final paid loss | `reported_loss × cdf_to_ultimate` | `V_ULTIMATES`, `V_PORTFOLIO_KPIS` | Dashboard, Triangle Explorer | $3,702.5M on the overall triangles |
| IBNR | Projected loss not yet paid | `reported_loss × cdf_to_ultimate − reported_loss` | `V_ULTIMATES`, `V_PORTFOLIO_KPIS` | Dashboard, Triangle Explorer | $382.2M |
| Change from prior | Current ultimate against prior carried ultimate | `(total_ultimate − prior_total_ultimate) / prior_total_ultimate × 100` | `V_PORTFOLIO_KPIS`, `V_RESERVE_WATERFALL` | Dashboard | +$110.9M (3.1%); prior ultimates were set at 97% of current |
| Anomalous link ratio | Link ratio far from its development period's mean | `ABS(link_ratio − AVG) > 1.5 × STDDEV` per triangle and period | `V_ANOMALIES` | Dashboard | 16 flags across five triangles, 15 in AY 2020 |
| Selected LDF | Chosen age-to-age factor | Fixed input | `SELECTED_FACTORS` | Triangle Explorer, Segment Analysis | 12→24: Collision Tier 1 1.423 vs. Tier 2 1.318 |

Dashes mean the value isn't part of the story on this data; read it in the app. Sample and Live numbers match exactly, as the README notes.

## Build it with CoCo

Open the cloned repository in Cortex Code and work through these phases. Each ends with a check.

1. **Understand the pack.** "Walk me through this repo: the tables and views in `sql/setup.sql`, the semantic view and agent in `sql/cortex-agent.sql`, and how the app reads data in Sample and Live mode."
   Done when you can trace one ultimate from `PAID_LOSS_TRIANGLES` through `V_CDFS` to `V_PORTFOLIO_KPIS`.
2. **Deploy it as-is.** Follow the README's Live mode steps, then: "Query `V_PORTFOLIO_KPIS` and `V_ANOMALIES` as `LOSS_TRIANGLE_ROLE` and compare them with the KPI table in BUILD-GUIDE.md."
   Done when the live totals and anomaly count match the table above.
3. **Map your data.** "Using the Map your data table in BUILD-GUIDE.md, build views over my claims warehouse that return the pack's table shapes. Don't change any source objects, and show me the SQL first."
   Done when the views return rows with the pack's column names and your triangles appear in the Triangle Explorer.
4. **Adapt the KPIs and screens.** "Add an incurred-loss triangle and a Bornhuetter-Ferguson ultimate next to chain-ladder, extend `LOSS_TRIANGLE_SV`, and update the Triangle Explorer. Show the before and after."
   Done when the KPI table above matches your reserving definitions.
5. **Tighten governance.** "Propose least-privilege grants for our reserving and pricing roles on these views, and a masking or row access policy if any segment must be restricted. Test each role."
   Done when each role sees only the segments it should, and none can write.
6. **Validate.** Run the checks below before anyone relies on it.

## Map your data

| Pack table.column | Meaning | Your source | Notes |
|---|---|---|---|
| `PAID_LOSS_TRIANGLES.triangle_id`, `triangle_name` | One triangle per coverage and segment | | Keys every other table |
| `PAID_LOSS_TRIANGLES.coverage`, `segment` | Coverage and split, for example tier | | Totals use `segment = 'overall'` only |
| `PAID_LOSS_TRIANGLES.accident_year`, `dev_month` | Accident year and age in months | | Ages step by 12; link ratios join on `dev_month + 12` |
| `PAID_LOSS_TRIANGLES.cumulative_paid` | Cumulative paid loss | | Values in $M; must be cumulative, not incremental |
| `PAID_LOSS_TRIANGLES.eval_date` | Evaluation date | | The latest diagonal is the max `dev_month` per accident year |
| `SELECTED_FACTORS.dev_period_from`, `dev_period_to`, `selected_ldf` | Your selected age-to-age factors | | Drives CDFs and ultimates |
| `TAIL_FACTORS.tail_factor` | Development beyond the last age | | Starts the CDF chain |
| `PRIOR_ULTIMATES.accident_year`, `prior_ultimate` | Prior carried ultimate | | Drives change from prior and the reserve bridge |

## Validate

- **Reconcile.** Compare reported paid, ultimate, and IBNR by triangle with your reserving system or last quarter's signed-off exhibits for the same evaluation date. Investigate any difference before going further.
- **Check the method.** Recompute a few link ratios and one CDF by hand, and confirm the overall and tier triangles aren't both counted in totals.
- **Tune the anomaly rule.** Look at which accident years it flags on your volumes, and decide whether 1.5 standard deviations is the right threshold before anyone acts on a flag.
- **Review the limitations.** Read the README's Known limitations, and have a qualified actuary review every AI-drafted statement against the triangles.
