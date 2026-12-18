# Build guide: Regulatory Change Tracker

How this pack is put together, how its numbers are defined, and how to adapt it to your own regulatory feeds and policy library with Cortex Code (CoCo). To install and run it, see the [README](README.md). The synthetic notices, policies, controls, and planted stories are described in [data/README.md](data/README.md).

## Outcome and users

Compliance teams receive a steady flow of new rules, guidance, and consultations. For each one they need to decide whether it applies, which obligations it creates, whether existing policies and controls already meet them, and who owns closing any gap before the effective date. Reading and mapping by hand is slow, and gaps surface late.

| User | Screen | Decision they make in the app |
|---|---|---|
| Regulatory change analyst | Change inbox, Notice detail | Whether a notice applies to the bank, confirming or overriding the AI assessment with a reason |
| Policy or control owner | Obligation map | Whether a mapped policy and control really meet the obligation, and which low-confidence matches need a closer look |
| Compliance manager | Gap tracker, Ask the rulebook | Who owns each gap, whether it will close before the rule takes effect, and what the rule and policy actually say |

## Architecture

```mermaid
flowchart LR
  subgraph src [Source data]
    repo[Synthetic PDFs and CSVs in this repo]
  end
  subgraph sf [Snowflake: REG_CHANGE_DEMO]
    repo --> git[RCT.RCT_REPO Git repository]
    git --> seed[RCT_SEED stage: policies, controls, owners]
    seed --> vec[POLICY_VECTORS and CONTROL_VECTORS via AI_EMBED]
    git --> stage[NOTICE_DOCS stage with directory table]
    stage --> stream[NOTICE_DOCS_STREAM]
    stream --> task[PROCESS_NOTICES_TASK]
    task --> proc[PROCESS_NEW_NOTICES procedure]
    proc --> notices[NOTICES: AI_PARSE_DOCUMENT, AI_EXTRACT, AI_COMPLETE]
    notices --> obl[OBLIGATIONS with embeddings]
    obl --> map[OBLIGATION_MAP: similarity, verdict, conflict]
    vec --> map
    map --> gaps[GAPS]
    notices --> chunks[RULEBOOK_CHUNKS view]
    chunks --> search[RULEBOOK_SEARCH Cortex Search]
    search --> agent[RULEBOOK_AGENT]
    appw[APP.NOTICE_DECISIONS and APP.GAP_UPDATES]
  end
  subgraph appLayer [App]
    client[lib/client.ts] --> mock[Sample: lib/mock JSON]
    client --> live[Live: app/api and lib/live-data.ts via snowflake-sdk]
  end
  live --> notices
  live --> map
  live --> gaps
  live --> agent
  live --> appw
```

| Snowflake capability | Where it's used |
|---|---|
| Git repository and stage | Loads the PDFs and CSVs from this public repo, with no file upload |
| Directory table, stream, task | New PDFs on `NOTICE_DOCS` are queued by the stream; the task runs every 5 minutes only when the stream has data |
| `AI_PARSE_DOCUMENT` (OCR) | Full text of each notice, for the reading pane and search |
| `AI_EXTRACT` | Header fields and the numbered requirements, as a table, against `EXTRACTION_SCHEMA` |
| `AI_EMBED`, `VECTOR_COSINE_SIMILARITY` | Matches each obligation to policy sentences and controls |
| `AI_COMPLETE` with structured output | Applicability and summary, coverage verdict, and policy-conflict check |
| Cortex Search and Cortex Agent | Answers questions across notices, policies, and controls, citing each source |
| Tables with app write-back | Analyst decisions and gap updates in the `APP` schema |

**One owner role.** ACCOUNTADMIN is used only for the account-level block. Everything else is owned by `REG_CHANGE_DEMO_ROLE`, the pipeline procedure runs as owner, and the app connects as that role with secondary roles off and bind variables for every statement. No row access or masking policies are defined; every user of the app role sees every gap.

**Resumable pipeline.** `PROCESS_NEW_NOTICES` skips work already done. If an AI call comes back empty, the notice is deleted and requeued on the next run, so a rerun picks up where it stopped.

**Applicability.** `AI_COMPLETE` reads each notice against the one-paragraph firm profile in `CONFIG` and returns `applicable`, a two-sentence summary, the products affected, and a one-sentence reason naming the notice's scope. Obligations of notices found not applicable are marked `Not assessed`. An analyst confirms or overrides every assessment.

**Mapping method.** Policies are split into sentences and embedded one vector per sentence, so a short obligation can match the one sentence that covers it. A policy's score is its best sentence. Each obligation keeps its two closest policies and two closest controls. `AI_COMPLETE` then judges them together and returns `Meets`, `Partially meets`, or `Does not meet`, plus whether a control would detect or prevent a breach. When the second policy also scores 0.6 or more, a second call checks whether the two policies conflict.

**Gap rules.** A gap opens for an obligation when the policies conflict (`Policy conflict`); when the verdict is `Partially meets` or `Does not meet`, no control covers it, and the closest control scores under 0.55 (`No control`); or when the verdict is `Does not meet` (`Requirement not met`). The owner is the team that owns the closest policy. The due date is 30 days before the effective date, but no earlier than 14 days after the business date in `CONFIG`.

## KPIs

| KPI | Definition | Formula | Source | Screen | On the synthetic data |
|---|---|---|---|---|---|
| Awaiting decision | Notices with no analyst decision yet | `count(notices with no row in NOTICE_DECISIONS)` | `NOTICES`, `APP.NOTICE_DECISIONS` | Change inbox | 25 of 25 in Sample mode, including the held-back notice |
| AI dismissals | Notices the AI found out of scope | `count(ai_applicable = FALSE)` | `NOTICES` | Change inbox | 2: RCN-2026-016 and RCN-2026-017 (not-applicable story) |
| Obligations extracted | Numbered requirements pulled from notices | `COUNT(*)` | `OBLIGATIONS` | Change inbox, Obligation map | 47 |
| Meet the rule | Obligations whose verdict is `Meets`, as a share of mapped obligations | `count(verdict = 'Meets') / count(mapped)` | `OBLIGATION_MAP` | Obligation map | 38 of 47 (81%) in Sample mode |
| Low-confidence matches | Mapped obligations whose closest policy or control scores under 0.55 | `count(MIN(policy_score, control_score) < 0.55)` | `OBLIGATION_MAP` | Obligation map | — |
| Gaps opened | Obligations with a gap from the mapping | `count(gap_type IS NOT NULL)` | `OBLIGATION_MAP`, `GAPS` | Obligation map | 4: one `Requirement not met` (RCN-2026-004), two `No control` (RCN-2026-011), one `Policy conflict` (RCN-2026-007) |
| Open gaps | Tracked gaps not yet closed | `count(status <> 'Closed')` | `GAPS`, `APP.GAP_UPDATES` | Gap tracker | 7 of 9 tracked in Sample mode (4 from mapping, 3 from prior reviews) |
| Overdue, Due in 30 days | Open gaps past their due date, or due within 30 days of today | `days_until(due) < 0`; `0 <= days_until(due) <= 30` | `GAPS` | Gap tracker | — |

Dashes mean the value isn't a planted story; read it in the app. Counts in Sample mode come from bundles captured from the live app on the same synthetic notices; AI wording and borderline verdicts can vary between runs, as the README's Known limitations explain.

## Build it with CoCo

Open the cloned repository in Cortex Code and work through these phases. Each ends with a check.

1. **Understand the pack.** "Walk me through `sql/setup.sql`: how a PDF moves from the stage through the stream, task, and `PROCESS_NEW_NOTICES`, which AI function runs at each step, and how a gap is opened."
   Done when you can explain the three gap types and the 0.55 and 0.6 thresholds.
2. **Deploy it as-is.** Follow the README's Live mode steps, including the held-back notice, then: "List the gaps from `AI mapping` and check them against the planted stories in data/README.md."
   Done when the four planted gaps appear, and RCN-2026-025 shows "via task".
3. **Map your data.** "Using the Map your data table in BUILD-GUIDE.md, load my policy library, controls, and owners into the pack's tables, and replace the firm profile in `CONFIG` with ours. Don't change any source objects."
   Done when `POLICY_VECTORS` and `CONTROL_VECTORS` are rebuilt on your library and a test notice maps to sensible policies.
4. **Adapt the KPIs and screens.** "Change the due-date rule to our remediation standard, add a `Partially meets` gap type, and show me the before and after on the Obligation map."
   Done when the KPI table above matches your definitions.
5. **Tighten governance.** "Add roles for analysts, policy owners, and managers; let owners update only their team's gaps with a row access policy; and test each role."
   Done when each role sees and changes only what your compliance process allows.
6. **Validate.** Run the checks below before anyone relies on it.

## Map your data

| Pack table.column | Meaning | Your source | Notes |
|---|---|---|---|
| `POLICIES.policy_id`, `title`, `policy_text` | Policy library | | Split into sentences and embedded; long documents need chunking |
| `POLICIES.owner_team`, `owner_name` | Policy owner | | Becomes the gap owner |
| `CONTROLS.control_id`, `policy_id`, `description`, `frequency` | Control library | | Description is embedded and judged |
| `CONTROLS.owner_name`, `owner_team` | Control owner | | Shown on the map |
| `OWNERS.team`, `owner_name` | Team owners | | Reassignment choices on the tracker |
| `NOTICE_FILES.notice_id`, `file_name`, `received_at`, `feed` | Intake register | | Files without a row are labeled "Manual upload" |
| `PRIOR_GAPS.gap_id`, `notice_id`, `gap_type`, `owner_team`, `due_date`, `status`, `evidence_url` | Gaps from earlier reviews | | Loaded into `GAPS` as work in flight |
| `CONFIG.firm_profile`, `as_of_date` | Firm scope and business date | | Drives applicability and due dates |
| `NOTICE_DOCS` stage | Incoming regulator PDFs | | Header fields and requirements come from `EXTRACTION_SCHEMA`; adjust it to your feeds' layout |

## Validate

- **Reconcile.** Take a notice your team has already assessed by hand and compare applicability, the extracted obligations, and the gaps with your own review. Investigate every difference before going further.
- **Check the thresholds.** Review every low-confidence match and a sample of `Meets` verdicts with policy owners. Tune the 0.55 and 0.6 thresholds on your library, not on this synthetic one.
- **Check the guardrails.** As each role, try to update a gap owned by another team and to read notices or gaps outside your remit. Each should fail once you have added the policies in phase 5.
- **Review the limitations.** Read the README's Known limitations and decide which ones matter for your rollout. Every AI suggestion stays subject to analyst review; this is not legal advice.
