# Identity Governance Hygiene

Turn access and authentication signals into accountable review work: ownerless access, stale leaver access, weak sign-in methods, excessive privilege, and entitlements nobody can explain.

A Snowflake example on synthetic data for a fictional company, Northstar Services. **[See the guide](https://sfc-gh-ooral.github.io/snow-packs/packs/identity-governance-hygiene/)** · **[Try it in your browser](https://sfc-gh-ooral.github.io/snow-packs/packs/identity-governance-hygiene/try/)** (no account needed)

![Identity Governance Hygiene control room: open remediation, critical signals, and the signal mix across five finding types](docs/images/01-overview.png)

For the full scenario, the people it's for, and a captioned walkthrough of every screen, see the [guide](https://sfc-gh-ooral.github.io/snow-packs/packs/identity-governance-hygiene/).

> **Synthetic data, illustrative logic.** Northstar Services and every person, application, and entitlement are fictional (`example.test` addresses). The rules and SLAs are examples, not a policy, benchmark, or compliance advice, and this isn't a production system.

## What's inside

| Screen | What it shows | Snowflake capability (live mode) |
| --- | --- | --- |
| **Overview** | Open remediation, critical signals, the finding count for each of the five finding types, and the first decisions to make. | Views over the identity tables and the decision log |
| **Remediation** | Every finding with its evidence, accountable owner, and SLA, filterable by finding type. Each opens a drawer to accept, edit, reject, or escalate with a note. | Decisions inserted into `AUDIT.REMEDIATION_DECISIONS` as the signed-in user |
| **Identity 360** | Opens on the person with the most findings (searchable by name or email): access by business label (for example *Finance: Administer access*), sign-in methods, and attached findings. | Views over identities, access, and sign-in methods |
| **Identity Agent** | Ask about the person on screen. Shows the steps the call performs, the answer, the SQL Cortex Analyst wrote, and the result rows. | Cortex Agent `IDENTITY_GOVERNANCE_AGENT`, Cortex Analyst on semantic view `IDENTITY_GOVERNANCE_SV` |
| **Decision log** | The human review trail. | `AUDIT.REMEDIATION_DECISIONS` |

The findings aren't hand-placed. The generator plants hygiene gaps in the source data and then detects every row that matches a rule, which gives 107 findings across 240 identities; see [`data/README.md`](data/README.md).

## Prerequisites

**No-account mode:** Node.js 20.19 or later. Nothing else.

**Live mode:**

- A Snowflake account with Cortex AI available in your region, or [cross-region inference](https://docs.snowflake.com/en/user-guide/snowflake-cortex/cross-region-inference) enabled. The agent uses `orchestration: auto`.
- A user with `ACCOUNTADMIN` and `SYSADMIN` to run `sql/setup.sql`. ACCOUNTADMIN creates the runtime role and the Git API integration; SYSADMIN creates and owns the warehouse, the database, and everything in them. The app then runs as the least-privilege role `IDENTITY_GOVERNANCE_HYGIENE_RUNTIME`.
- Key-pair authentication for your Snowflake user (steps below). A programmatic access token also works.
- Any edition: the example uses no Enterprise-only features (no masking, row access policies, or Access History). It hasn't been tested on Standard Edition yet.

Tested in December 2026 on AWS US East (N. Virginia) with Node.js 22 and `snowflake-sdk` 3.4.

## Quick start (no account)

```bash
git clone https://github.com/sfc-gh-ooral/snow-packs
cd snow-packs/packs/identity-governance-hygiene
npm install
npm run dev
```

Open <http://localhost:3000>. The header switch shows **Sample**: the bundled synthetic data in `lib/mock/identity.json`, generated from the same seed as the CSVs Live mode loads. Identity Agent answers are real agent answers recorded from this data, labelled **Sample AI response**. They wait a few seconds and show the same steps the live agent takes. Sample mode answers the three suggested questions for the featured identity. Live mode answers anything.

## Live mode: deploy to your account

1. **Run setup.** Open `sql/setup.sql` in a Snowsight SQL worksheet and **Run All** as ACCOUNTADMIN. It loads the synthetic CSVs from this public repository through a Git repository clone. Nothing needs editing. Re-running it resets the example, including recorded decisions.
2. **Create a key pair** and register it on your user:
   ```bash
   mkdir -p ~/.snowflake/keys
   openssl genrsa 2048 | openssl pkcs8 -topk8 -inform PEM -out ~/.snowflake/keys/igh_rsa_key.p8 -nocrypt
   openssl rsa -in ~/.snowflake/keys/igh_rsa_key.p8 -pubout
   ```
   ```sql
   ALTER USER <YOUR_USER> SET RSA_PUBLIC_KEY_2 = '<public key body, without the BEGIN/END lines>';
   ```
3. **Configure the app.** Copy `.env.example` to `.env.local` (git-ignored) and set `SNOWFLAKE_ACCOUNT` (`<orgname>-<account_name>`), `SNOWFLAKE_USERNAME` (the user that ran setup), and `SNOWFLAKE_PRIVATE_KEY_PATH`. To use a programmatic access token instead, set `SNOWFLAKE_TOKEN`.
4. **Run it.** `npm run dev`. The header switches to **Live**; Identity Agent answers show the role and measured latency. You can switch back to Sample at any time. If a live call fails, the screen shows what to fix; it never falls back to sample data.
5. **Clean up.** Run `sql/cleanup.sql` as ACCOUNTADMIN. It drops everything below and ends with `SHOW` commands that should all return no rows.

The app never asks for credentials in the browser.

### Objects created

| Object | Name | Notes |
| --- | --- | --- |
| Role | `IDENTITY_GOVERNANCE_HYGIENE_RUNTIME` | Least-privilege app role: reads `CORE`, records decisions, uses the agent. Granted to the user who runs setup and to `SYSADMIN` |
| Warehouse | `IDENTITY_GOVERNANCE_HYGIENE_WH` | XSMALL, `AUTO_SUSPEND = 60`, initially suspended |
| Database | `IDENTITY_GOVERNANCE_HYGIENE_DB` (schemas `CORE`, `AUDIT`) | 8 tables loaded from the CSVs, `PACK_METADATA`, views `REMEDIATION_QUEUE`, `USE_CASE_SUMMARY`, `IDENTITY_SUMMARY`, `IDENTITY_ACCESS`, semantic view `IDENTITY_GOVERNANCE_SV`, agent `IDENTITY_GOVERNANCE_AGENT`, Git repository `IDENTITY_GOVERNANCE_HYGIENE_REPO`, stage `IDENTITY_DATA`, table `AUDIT.REMEDIATION_DECISIONS` |
| Integration | `IDENTITY_GOVERNANCE_HYGIENE_GIT_API` | Read-only access to `https://github.com/sfc-gh-gcohen/`, no credentials |

Setup changes nothing that already exists outside these objects.

## Expected cost and time

Measured in our test account (XSMALL warehouse, December 2026):

| Step | Time | Compute |
| --- | --- | --- |
| `sql/setup.sql` | About 40 seconds from a clean account (38 to 45 seconds measured) | Included below |
| Setup plus a full live walkthrough of every screen | – | **0.118 warehouse credits** on `IDENTITY_GOVERNANCE_HYGIENE_WH` (`WAREHOUSE_METERING_HISTORY`) |
| Identity Agent questions | 15 to 24 seconds each in the December run (up to 31 seconds seen earlier) | About **0.09 AI credits per question** (0.364 for 4 questions, from `CORTEX_AGENT_USAGE_HISTORY`) |

Agent cost depends on the model chosen by `orchestration: auto` and on the question. Run `sql/cleanup.sql` when you're done.

## Known limitations

- The detection rules are deliberately simple and run once in the generator; Live mode reads their output. Production detection would run on a schedule over your own identity sources.
- Sample decisions last until the dev server restarts (or the page reloads, in the hosted example). Live decisions persist in the audit table; the runtime role can insert but not delete them.
- Identity Agent answers are generated by a model: they can vary between runs and can be wrong, and they are recommendations only. A person records every decision. The app shows the SQL and result rows for every answer so you can check them.
- Sample mode answers only the three suggested questions for the featured identity, and says so for anything else rather than inventing an answer.
- Review and adapt the role grants, data mapping, retention, and write-back controls before production use.

## Customize with Cortex Code

Open this repository in [Cortex Code](https://docs.snowflake.com/en/user-guide/cortex-code/cortex-code) and try:

- `Explain this pack's data model and map it to my development schema without changing any objects.`
- `Replace the generated source with my identity and entitlement tables. Propose the least-privilege grants and reconciliation tests before editing.`
- `Add a new identity hygiene finding type across the generator, setup.sql views, the semantic view, Sample and Live data, and the queue. Propose tests first.`

For the full walkthrough, see [BUILD-GUIDE.md](BUILD-GUIDE.md).

## How it works

- **One generator, two modes.** `scripts/generate-data.mjs` writes the CSVs that `sql/setup.sql` loads and the bundle Sample mode reads, from one seed. `npm test` checks that both agree with `data/evidence-manifest.json`.
- **Least privilege.** The app runs as `IDENTITY_GOVERNANCE_HYGIENE_RUNTIME` with secondary roles off. It can read `CORE`, use the agent, and insert into the decision log, nothing else.
- **Agent over a semantic view.** `IDENTITY_GOVERNANCE_AGENT` answers through Cortex Analyst on `IDENTITY_GOVERNANCE_SV`, called server-side with `SNOWFLAKE.CORTEX.DATA_AGENT_RUN`.
- **Split data layer.** Screens read through `lib/identity-data.ts`: bundled JSON in Sample mode, `lib/live-data.ts` with bind variables in Live mode.

For the architecture, how governance is enforced, KPI definitions, and how to map your own data, see [BUILD-GUIDE.md](BUILD-GUIDE.md).

## Project layout

```text
BUILD-GUIDE.md           Architecture, KPI definitions, build with Cortex Code, map your data
app/                     Next.js App Router pages (overview, queue, identity, decisions) and API routes
components/              App shell, mode switch, proposal drawer, Identity Agent panel
lib/identity-data.ts     The data interface every screen uses
lib/mock-data.ts         No-account implementation; replays recorded agent answers
lib/live-data.ts         Live implementation (bind variables only) and agent response parsing
scripts/                 generate-data.mjs, export-sample.mjs, build-hosted-example.mjs, capture-screenshots.mjs
sql/                     setup.sql and cleanup.sql
data/                    Synthetic CSVs, evidence manifest, and data/README.md (detection rules)
tests/                   Vitest: generator, Sample data, SQL lifecycle, live contract, public safety
docs/                    GitHub Pages guide, DESIGN.md, screenshots, and the hosted example in docs/try/
```

`npm test` runs the checks. `npm run build:example` rebuilds the hosted example in `docs/try/`, and `npm run capture` refreshes the screenshots from it. After changing the generator, semantic view, or agent instructions, rerun setup and `npm run export-sample` to re-record the Sample agent answers.

## Work on this with Snowflake

<!-- [snow-packs:contact] -->
Your Snowflake account team can explore this use case with you, map it to your own data, and build it with you.

**[Email my account team](mailto:?subject=Snow%20Packs%3A%20Identity%20Governance%20Hygiene&body=Hi%2C%0A%0AWe%27d%20like%20to%20talk%20with%20our%20Snowflake%20account%20team%20about%20the%20Identity%20Governance%20Hygiene%20Snow%20Pack%3A%0Ahttps%3A%2F%2Fsfc-gh-ooral.github.io%2Fsnow-packs%2Fpacks%2Fidentity-governance-hygiene%2F%0A%0AWhat%20we%27d%20like%20to%20do%20with%20it%3A%0A%0AWhere%20we%20are%20%28exploring%2C%20testing%20it%20in%20our%20account%2C%20or%20ready%20to%20build%20together%29%3A%0A%0AGood%20times%20to%20meet%3A%0A%0AThanks%2C)** (opens a pre-filled email you send from your own mail app). Not sure who your account team is? Email [oz.oral@snowflake.com](mailto:oz.oral@snowflake.com?subject=Snow%20Packs%3A%20Identity%20Governance%20Hygiene&body=Hi%2C%0A%0AWe%27d%20like%20to%20talk%20with%20our%20Snowflake%20account%20team%20about%20the%20Identity%20Governance%20Hygiene%20Snow%20Pack%3A%0Ahttps%3A%2F%2Fsfc-gh-ooral.github.io%2Fsnow-packs%2Fpacks%2Fidentity-governance-hygiene%2F%0A%0AWhat%20we%27d%20like%20to%20do%20with%20it%3A%0A%0AWhere%20we%20are%20%28exploring%2C%20testing%20it%20in%20our%20account%2C%20or%20ready%20to%20build%20together%29%3A%0A%0AGood%20times%20to%20meet%3A%0A%0AThanks%2C) and we'll connect you.
<!-- [/snow-packs:contact] -->

## Deployment tracking

<!-- [snow-packs:tracking] -->
This pack labels what it runs and creates in your Snowflake account, so Snowflake can recognize Snow Packs deployments from standard account metadata. Nothing is sent anywhere, and the labels hold only the pack's name, version, and file: no data, user, or account details.

- Its SQL scripts set a query tag, `{"origin":"snow-packs","pack":"identity-governance-hygiene","version":"2026-12","event":"setup","script":"<file>"}` (the event is `setup`, `data`, `cleanup`, or `demo`), and unset it at the end.
- The databases, schemas, and warehouses it creates carry `[snow-packs:identity-governance-hygiene@2026-12]` in their comment.
- In live mode, the app's Snowflake sessions carry the same tag with `"event":"runtime"`.

To remove the labels, delete the lines between the `[snow-packs:tracking]` markers in the SQL scripts and the app's connection code.
<!-- [/snow-packs:tracking] -->

## License and disclaimer

Licensed under the [Apache License 2.0](LICENSE).

This is an illustrative example provided as-is. It isn't an official Snowflake product and isn't supported by Snowflake Support. It contains no customer data. Review and test before any production use.

Owner: Godert Cohen · Last reviewed: December 2026
