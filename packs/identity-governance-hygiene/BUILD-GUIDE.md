# Identity Governance Hygiene: build guide

How the pack is made, how its numbers are defined, and how to adapt it to your own identity data with Cortex Code (CoCo). For prerequisites, commands, the objects created, cost, and limitations, see the [README](README.md).

## Outcome and users

Identity hygiene gaps (leavers who keep access, admin rights outside manager roles, password-only sign-ins, entitlements with no owner or description) usually surface in an audit. The pack turns each gap into a finding with evidence, a proposed fix, an accountable owner, and an SLA, and records the human decision.

| User | Uses | Decision they make |
| --- | --- | --- |
| Access reviewer | Remediation queue, proposal drawer | Accept, edit, reject, or escalate each finding |
| Identity owner or manager | Identity 360, Identity Agent | What to fix first for one person, and why |
| Governance lead | Overview, Decision log | Where hygiene needs attention; evidence that decisions were made |

## Architecture

```mermaid
flowchart LR
  G[scripts/generate-data.mjs<br>seed + as-of date] --> CSV[data/csv/*.csv.gz]
  G --> B[lib/mock/identity.json]
  CSV -- Git repository + COPY INTO --> S[CORE tables and views]
  S --> SV[Semantic view<br>IDENTITY_GOVERNANCE_SV]
  SV --> AG[Cortex Agent<br>IDENTITY_GOVERNANCE_AGENT]
  AG -. npm run export-sample .-> REC[lib/sample/agent-answers.json]
  B --> M[lib/mock-data.ts<br>Sample]
  REC --> M
  S --> L[lib/live-data.ts<br>Live, runtime role]
  AG --> L
  M --> API[app/api/data]
  L --> API
  API --> UI[Next.js screens]
  M -. hosted example, no server .-> UI
  UI --> D[AUDIT.REMEDIATION_DECISIONS<br>Live decisions]
```

One generator writes both the CSVs that `sql/setup.sql` loads and the bundle Sample mode reads, so both modes show the same records. Screens call one interface (`lib/identity-data.ts`); the server picks Sample or Live per request, and the hosted example calls the Sample source in the browser.

| Snowflake capability | Where it is used |
| --- | --- |
| Git repository, `COPY FILES`, `COPY INTO` | `sql/setup.sql` loads the synthetic CSVs from this public repository |
| Views | `REMEDIATION_QUEUE` (findings plus latest decision), `USE_CASE_SUMMARY`, `IDENTITY_SUMMARY`, `IDENTITY_ACCESS`: every screen in Live mode |
| Semantic view | `IDENTITY_GOVERNANCE_SV` over people, access, sign-in methods, and findings, for Cortex Analyst |
| Cortex Agents and Cortex Analyst | `IDENTITY_GOVERNANCE_AGENT` with one Cortex Analyst tool, called with `SNOWFLAKE.CORTEX.DATA_AGENT_RUN` from the Identity Agent panel |
| Role-based access control | `IDENTITY_GOVERNANCE_HYGIENE_RUNTIME`: the only role the app uses |
| Key-pair authentication or a programmatic access token | `lib/snowflake.ts`, server side only |

**How governance is enforced**

- **Least privilege.** The runtime role can read `CORE`, use the semantic view, the agent, and the warehouse, and only `INSERT` into `AUDIT.REMEDIATION_DECISIONS`. It can't update or delete decisions. The connection runs `USE SECONDARY ROLES NONE`, so the user's other roles never widen access.
- **Server-side credentials.** The browser never sees Snowflake credentials; it calls `/api/data`, which allows a fixed list of operations and validates every argument. Every Live query uses bind variables.
- **Accountable decisions.** `DECIDED_BY` is `CURRENT_USER()` in Snowflake, not a value the browser sends. A decision is written with a conditional `MERGE` that inserts only while the finding has no decision, and the first recorded decision is the one that counts. If two reviewers submit at the same moment, the second gets a conflict error; its row stays in the audit table but doesn't change the finding.
- **Fail-closed.** If a Live call fails, the screen shows what to fix; it never falls back to Sample data.
- **Labelled AI.** Sample agent answers are recorded from the live agent and labelled Sample AI response. Live answers show the role and measured latency. The agent recommends; a person records every decision.

**Detection method.** The generator plants hygiene gaps at fixed rates, then runs five rules over every row (see [data/README.md](data/README.md)). A finding is raised for every match, not hand-placed, and its severity and SLA come from its type.

## KPIs

Values are for seed `20261210` and as-of date `2026-12-01` (`data/evidence-manifest.json`), with no decisions recorded.

| KPI | Definition | Formula | Source | Screen | On the synthetic data |
| --- | --- | --- | --- | --- | --- |
| Identities in scope | People in the governance dataset | `COUNT(*)` | `CORE.IDENTITIES` | Overview | 240 |
| Access assignments | Identity-to-entitlement assignments | `COUNT(*)` | `CORE.ASSIGNMENTS` | Overview | 665 |
| Open remediation | Findings with no decision yet | `COUNT_IF(effective_status = 'OPEN')` | `CORE.REMEDIATION_QUEUE` | Overview, rail | 107 |
| Critical signals | Findings with critical severity | `COUNT_IF(severity = 'CRITICAL')` | `CORE.REMEDIATION_QUEUE` | Overview | 30 (all stale leaver access, and excessive access on high-criticality applications) |
| Findings by type | Findings per finding type | `COUNT(*)` grouped by `use_case` | `CORE.USE_CASE_SUMMARY` | Overview | Weak authentication 46, excessive access 29, ownerless access 15, stale leaver access 13, poor descriptions 4 |
| Finding rate | Findings of a type per identity in scope | `COUNT(*) / COUNT(identities)` | `CORE.USE_CASE_SUMMARY` (`finding_rate`) | Not on a screen; a view column for your own reporting | 1.7% (poor descriptions) to 19.2% (weak authentication) |
| Accepted | Findings whose latest decision is accept or edit | `COUNT_IF(effective_status IN ('ACCEPT', 'EDIT'))` | `CORE.USE_CASE_SUMMARY` (`accepted_count`) | Not on a screen; decided findings leave Open remediation | 0 until a reviewer decides |
| Due versus overdue | SLA due date compared with the as-of date | `sla_due_on >= as_of_date` gives `DUE` | `CORE.REMEDIATION_PROPOSALS` (`sla_state`) | Queue, proposal drawer | 71 due, 36 overdue |
| Featured identity | The person with the most findings, shown first in Identity 360 | `ORDER BY finding_count DESC, display_name` | `CORE.IDENTITY_SUMMARY` | Identity 360 | Riley Blake, 7 findings (next highest: 3) |

The numbers are illustrative and apply only to this synthetic data set. They aren't benchmarks or policy recommendations.

## Build it with CoCo

| Phase | Prompt | Done when |
| --- | --- | --- |
| 1. Understand the pack | `Explain how lib/identity-data.ts, lib/mock-data.ts, and lib/live-data.ts keep Sample and Live equivalent, and where each Overview number comes from. Don't change anything.` | You can name the four screens, the decision lifecycle, and the source object of each KPI above. |
| 2. Deploy as-is | `Walk me through the README's Live mode steps for my account, then check that the table counts match data/evidence-manifest.json.` | Live mode shows 240 identities and 107 open findings, and `sql/cleanup.sql` is understood. |
| 3. Map your data | `Map my identity, application, entitlement, assignment, and sign-in tables to the columns in BUILD-GUIDE.md's Map your data table. Propose views with the same columns and reconciliation queries. Don't change objects.` | Every column in the worksheet has a source and a check. |
| 4. Adapt the rules and screens | `Add a new finding type (for example dormant accounts unused for 90 days) across generate-data.mjs, the setup.sql views, the semantic view, Sample and Live data, and the queue tabs. Propose tests first.` | The new type is deterministic, visible in both modes, and covered by `npm test`. |
| 5. Tighten governance | `Review the runtime role's grants and the /api/data validation for my environment: who can decide which findings, retention for decisions, and how reviewers sign in. Propose changes without applying them.` | Grants, reviewer identity, and retention are decided and written down. |
| 6. Validate | `Reconcile the Overview numbers against queries I already trust, and test the guardrails listed in BUILD-GUIDE.md's Validate section.` | Differences are explained and every guardrail is tested. |

## Map your data

Only the columns the rules, KPIs, and screens depend on.

| Pack table.column | What it means | Your source | Notes |
| --- | --- | --- | --- |
| `IDENTITIES.lifecycle_state`, `left_on` | Active or left, and when | | Drives stale leaver access |
| `IDENTITIES.title`, `manager_name` | Job title and line manager | | Manager and Director titles may hold admin access; the manager owns most findings |
| `ENTITLEMENTS.entitlement_name`, `access_level`, `permission_code` | Business label and View / Manage / Administer level | | Labels like *Finance: Administer access* are what reviewers see |
| `ENTITLEMENTS.owner_name` | Accountable owner of the entitlement | | Empty string means ownerless access |
| `ENTITLEMENTS.description` | Business purpose in the catalog | | Empty string on an assigned entitlement means poor description |
| `APPLICATIONS.criticality`, `owner_name` | Application risk and owner | | High criticality raises excessive access to critical severity |
| `ASSIGNMENTS.identity_id`, `entitlement_id`, `source`, `last_used_on` | Who holds what, directly or through a group | | The access inventory behind Identity 360 |
| `AUTHENTICATION_METHODS.method`, `phishing_resistant` | Enrolled sign-in methods | | No phishing-resistant method on an active identity means weak authentication |
| `REMEDIATION_PROPOSALS.*` | Findings with evidence, owner, severity, and SLA | | Produced by your detection job in production, not loaded |
| `AUDIT.REMEDIATION_DECISIONS.*` | Human decisions | | Written by the app; keep `decided_by` from the Snowflake session |

## Validate

- Run `npm test`: the generator, Sample numbers, SQL lifecycle, live response parsing, API validation, and a public-safety scan.
- Reconcile identities, assignments, and findings per type with queries over your sources, and check that every finding has supporting rows, not just a label.
- Compare Sample and Live on the same data: Overview numbers, the queue for each type, and one person in Identity 360.
- Test the guardrails: the runtime role can't update or delete decisions; a second decision on the same finding is rejected; a failed Live call shows an error, not Sample data; the browser never receives credentials.
- Ask the Identity Agent questions you already know the answer to, and check its SQL.
- Run `sql/cleanup.sql` and confirm its `SHOW` checks return no rows.

Toward production: replace the generator with a scheduled detection job over approved identity, HR, directory, and application feeds; keep the same view columns so the app keeps working; and move decision writes behind a reviewed workflow with retention and monitoring.
