# Build guide: One Answer Across Agents

How this pack is put together, how its metrics and agreement checks are defined, and how to adapt it to your own glossary, wiki, and agents with Cortex Code (CoCo). To install and run it, see the [README](README.md). The synthetic data and its planted stories are described in [data/README.md](data/README.md).

## Outcome and users

When several teams build agents on the same data, each one carries its own prompt and its own definitions, so they give different answers to the same question. This pack captures business context once, in governed semantic views and an approved procedure index, and reuses it in every agent.

| User | Screen | Decision they make in the app |
|---|---|---|
| Data office lead | Overview, Consistency monitor | Whether agents agree enough to be trusted, and which domains still have open conflicts |
| Data product owner | Context inventory, Conflict resolver | Which definition of a term is approved, and which wiki page is superseded |
| Agent builder | Side by side, Domain composer | Whether to wire a team agent to the governed semantic views and search index instead of its own prompt |

## Architecture

```mermaid
flowchart LR
  subgraph src [Context sources]
    wiki[30 synthetic wiki pages]
    bi[BI model export]
  end
  subgraph sf [Snowflake: GOVERNED_CONTEXT_DEMO]
    core[CORE tables and flag views ACCOUNTS_V and SERVICE_V]
    wiki --> pages[CONTEXT.WIKI_PAGES]
    bi --> biexp[CONTEXT.BI_MODEL_EXPORT]
    pages --> ext[AI_EXTRACT: CANDIDATE_DEFINITIONS]
    ext --> terms[CONTEXT_TERMS glossary and CONFLICTS]
    biexp --> terms
    terms --> build[BUILD_ACCOUNTS_SV procedure]
    core --> sv[ACCOUNTS_SV, SERVICE_SV, ADVISORS_SV]
    build --> sv
    pages --> search[PROCEDURES_SEARCH]
    sv --> agents[Governed agents and ORCHESTRATOR_AGENT]
    search --> agents
    approve[APPROVE_DEFINITION] --> terms
    approve --> build
    agents --> eval[RUN_CONSISTENCY_EVAL and EVAL_RESULTS]
    ung[ASK_UNGOVERNED: AI_COMPLETE baseline] --> eval
    tags[CONTEXT_STATUS and CONTEXT_OWNER tags] -.-> sv
  end
  subgraph appLayer [App]
    data[lib/context-data.ts] --> mock[Sample: lib/mock-data.ts]
    data --> live[Live: lib/live-data.ts as GCL_DEMO_ROLE]
  end
  live --> agents
  live --> terms
  live --> eval
```

| Snowflake capability | Where it's used |
|---|---|
| `AI_EXTRACT` | Mines one term and definition from each wiki page into `CANDIDATE_DEFINITIONS` |
| Semantic views | `ACCOUNTS_SV` (compiled from the glossary, with synonyms and a verified query), `SERVICE_SV`, `ADVISORS_SV` |
| Cortex Search | `PROCEDURES_SEARCH` over wiki pages that aren't superseded |
| Cortex Agents | Two governed team agents sharing `ACCOUNTS_SV` and `PROCEDURES_SEARCH`, and an orchestrator over three domain views |
| `AI_COMPLETE` | Ungoverned baseline agents, conflict explanations, and the agreement judge |
| Object tags | `CONTEXT_STATUS` and `CONTEXT_OWNER` on each semantic view, read with `SYSTEM$GET_TAG` |
| Stored procedures | `BUILD_ACCOUNTS_SV`, `APPROVE_DEFINITION`, `JUDGE_PAIR`, `RUN_CONSISTENCY_EVAL` |
| Task | `NIGHTLY_CONSISTENCY_EVAL`, created suspended |

**The glossary is the source of truth.** `CONTEXT_TERMS` holds each term's definition, owner, source, status, and semantic-view expression. `BUILD_ACCOUNTS_SV` compiles every approved or conflicted accounts metric into `ACCOUNTS_SV`, carrying the definition, status, owner, and source into the metric comment, so the agents read the same context the owner approved.

- **Approval is one call.** `APPROVE_DEFINITION` resolves the conflict, updates the term, marks the losing wiki page superseded, records the decision, rebuilds `ACCOUNTS_SV`, refreshes Cortex Search, and sets the view's status tag to `approved` once no accounts conflicts remain.
- **Conflicted terms still answer.** While *active account* is in conflict, the view uses the funded definition from `WIKI-03` provisionally, so the governed agents agree from the start but can't answer net new accounts until that BI metric is approved.
- **Domains stay separate.** The orchestrator routes each question to the Accounts, Service, or Advisors view and shows which one answered; nothing is merged into one model.
- **Agreement is judged by an LLM.** `JUDGE_PAIR` asks `AI_COMPLETE` for a JSON verdict on whether two answers give the same core facts, ignoring wording. If either answer can't answer, they don't agree.
- **The baseline is simulated.** `ASK_UNGOVERNED` stands in for a team agent: `AI_COMPLETE` with the team's own definition, its own count, and its bookmarked page.

## KPIs

| KPI | Definition | Formula | Source | Screen | On the synthetic data |
|---|---|---|---|---|---|
| Active accounts (governed) | OPEN with a balance above zero, the `WIKI-03` definition | `SUM(ac.funded_flag)` | `ACCOUNTS_SV` (`active_accounts`), verified query | Overview, Side by side | 120,402 (story 1) |
| Logged in within 90 days | OPEN with a login after 2026-08-17, the `WIKI-11` definition the maintenance agent uses | `COUNT_IF(status = 'OPEN' AND last_login_date > DATEADD(day, -90, '2026-11-15'))` | `ASK_UNGOVERNED`, `ACCOUNTS_V` | Overview, Side by side | 98,115 (story 1) |
| Net new accounts (30 days) | Opened minus closed in the last 30 days | `SUM(ac.opened_30d_flag) - SUM(ac.closed_30d_flag)` | `ACCOUNTS_SV` after approval | Conflict resolver, Side by side | 370 (story 3) |
| Average balance | Mean balance across funded accounts | `AVG(NULLIF(ac.balance, 0))` | `ACCOUNTS_SV` (`average_balance`) | Context inventory | — |
| Open service requests | Requests with status OPEN or IN_PROGRESS | `SUM(sr.open_flag)` | `SERVICE_SV` (`open_requests`) | Domain composer | — |
| Average resolution days | Days from open to close; open requests excluded | `AVG(sr.resolution_days)` | `SERVICE_SV` (`avg_resolution_days`) | Domain composer | — |
| Agreement rate | Share of question-bank questions where an agent pair agrees, by night and pair | `ROUND(100 * AVG(IFF(agree, 1, 0)))` | `EVAL_RESULTS` | Overview, Consistency monitor | After the three approvals: governed 6 of 6, ungoverned 2 to 3 of 6, depending on the run |

Dashes mean the value isn't a planted story; read it in the app. The first 14 nights on the monitor are seeded (`seeded = TRUE`); only runs you start, or the task, are real, as [data/README.md](data/README.md) explains.

## Build it with CoCo

Open the cloned repository in Cortex Code and work through these phases. Each ends with a check.

1. **Understand the pack.** "Walk me through this repo: the objects in `sql/setup.sql`, how `CONTEXT_TERMS` becomes `ACCOUNTS_SV`, what `APPROVE_DEFINITION` changes, and how the app reads data in Sample and Live mode."
   Done when you can say which table you would edit to change what "active account" means.
2. **Deploy it as-is.** Follow the README's Live mode steps, then: "Ask both governed agents and both ungoverned baselines how many active accounts we have, and show me the four answers."
   Done when you see 120,402 from the governed pair and the 120,402 vs. 98,115 split from the baselines.
3. **Map your data.** "Using the Map your data table in BUILD-GUIDE.md, map my account and service tables to the pack's CORE tables as views, and load my wiki export and BI model into `CONTEXT`. Don't change any source objects."
   Done when `AI_EXTRACT` produces candidate definitions from your pages and the flag views return rows.
4. **Adapt the glossary and metrics.** "Draft `CONTEXT_TERMS` rows for my top ten business terms with owners and sources, flag the conflicts, and rebuild `ACCOUNTS_SV`. Show me the before and after."
   Done when the KPI table above matches your definitions and every term has an owner.
5. **Tighten governance.** "Restrict `APPROVE_DEFINITION` to a data-owner role, keep agents on a read-only role, and test that an agent role can't change the glossary."
   Done when only named owners can approve, and every approval appears in `DECISIONS`.
6. **Validate.** Run the checks below before anyone relies on it.

## Map your data

| Pack table.column | Meaning | Your source | Notes |
|---|---|---|---|
| `CORE.ACCOUNTS.account_id`, `account_type`, `advisor_id` | Account and owner | | Grain of `ACCOUNTS_SV` |
| `CORE.ACCOUNTS.status`, `balance` | Status and balance on the as-of date | | Drive `funded_flag` |
| `CORE.ACCOUNTS.last_login_date` | Last client login | | Drives `recent_login_flag` |
| `CORE.ACCOUNTS.opened_date`, `closed_date` | Lifecycle dates | | Drive net new accounts |
| `CORE.ACCOUNT_EVENTS.event_type`, `event_date` | Account lifecycle events | | Address and beneficiary changes |
| `CORE.SERVICE_REQUESTS.request_type`, `status`, `opened_date`, `days_to_close` | Service requests | | Open requests and resolution time |
| `CONTEXT.WIKI_PAGES` | Procedure and definition pages, with a status | | Indexed by Cortex Search unless superseded |
| `CONTEXT.BI_MODEL_EXPORT.export` | BI model metrics as JSON | | Compared with the semantic view |
| `CONTEXT.CONTEXT_TERMS.owner`, `status`, `sv_expression` | Governed glossary | | Compiled into `ACCOUNTS_SV` |

## Validate

- **Reconcile.** Compare each governed metric with the number your BI tool or finance team already reports for the same as-of date. Investigate any difference before approving the term.
- **Check the guardrails.** Confirm superseded pages no longer come back from Cortex Search, and that agent roles can read the semantic views but can't call `APPROVE_DEFINITION`.
- **Review the judge.** Read a sample of judge notes in `EVAL_RESULTS` by hand. Borderline answers can flip between runs, so set an agreement threshold you're comfortable with before acting on the trend.
- **Review the limitations.** Read the README's Known limitations and decide which ones matter for your rollout.
