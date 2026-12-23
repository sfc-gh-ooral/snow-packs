# Regulatory Change Tracker

Help compliance teams read new rules and guidance, map obligations to internal policies and controls, and track the gaps to closure.

**[Open the guide](https://sfc-gh-ooral.github.io/snow-packs/packs/regulatory-change-tracker/)** · **[Try the example in your browser](https://sfc-gh-ooral.github.io/snow-packs/packs/regulatory-change-tracker/try/)** (no account needed)

A fictional retail bank, Brivanta Bank, receives notices from fictional regulators. Snowflake Cortex AI reads each one, maps its obligations to the bank's policies and controls, and opens gaps with an owner and a due date. Analysts confirm or override every AI suggestion.

> **Synthetic data, illustrative logic.** The bank, the regulators, the rules, the policies and every person are fictional and were written for this example. Nothing is copied from real regulatory text. This is not legal, regulatory, or compliance advice, and not a production system.

![Change inbox: KPI tiles, effective-date runway chart and the three-pane notice docket](docs/images/01-change-inbox.png)

The app is dressed as **Obliqa Change Desk**, a fictional product (design notes in [docs/DESIGN.md](docs/DESIGN.md)): warm paper, black ink and one redline red for what changed, with a top bar showing the Sample/Live environment.

## What's in the app

| Screen | What it shows | Snowflake capability |
| --- | --- | --- |
| Change inbox | KPI tiles, an effective-date runway chart, and a three-pane docket (filters, notices, reading pane) with the AI assessment, decision and obligations | Stage, stream and task; AI_PARSE_DOCUMENT; AI_COMPLETE |
| Notice detail | AI assessment (re-run on demand), analyst decision with reason, obligations with their mapping, source PDF and parsed text. **Extract again** re-runs Document AI on the PDF; **Re-map this obligation** re-embeds it, re-ranks policies and controls and asks for a fresh coverage verdict | AI_COMPLETE structured output; AI_PARSE_DOCUMENT and AI_EXTRACT (pipeline and on demand); AI_EMBED + VECTOR_COSINE_SIMILARITY (pipeline and on demand) |
| Obligation map | Every obligation with its two closest policies and closest control, similarity scores, coverage verdict; gaps highlighted | AI_EMBED + VECTOR_COSINE_SIMILARITY; AI_COMPLETE |
| Gap tracker | Board and table views of gaps with owner, due date, status, evidence and history; owners update them; CSV export | Tables with app write-back |
| Ask the rulebook | Q&A with staged progress, a streamed answer, citation chips and source index cards | Cortex Agents; Cortex Search |

Planted stories (see [data/README.md](data/README.md)): a complaint deadline the procedure no longer meets, two obligations with no control, two policies that conflict, and a notice that does not apply to the bank.

## Prerequisites

- **No-account mode:** Node.js 20.19 or later.
- **Live mode:** a Snowflake account (any edition) where Cortex AI functions (AI_PARSE_DOCUMENT, AI_EXTRACT, AI_EMBED, AI_COMPLETE with `claude-sonnet-4-5`), Cortex Search and Cortex Agents are available natively or through [cross-region inference](https://docs.snowflake.com/en/user-guide/snowflake-cortex/cross-region-inference). ACCOUNTADMIN, or a role that can create roles, warehouses, databases and API integrations and grant EXECUTE TASK. Tested in November 2026 on AWS US East 1 with Node.js 22 and Next.js 16.

## Quick start (no account)

```bash
git clone https://github.com/sfc-gh-ooral/snow-packs
cd snow-packs/packs/regulatory-change-tracker
npm install
npm run dev
```

Open http://localhost:3000. The app runs on bundled data captured from the live app on the same synthetic notices. AI answers are labeled **Sample AI response** and arrive after a short delay with the same progress steps as the live call. Decisions and gap updates are kept in memory for the session.

## Live mode: deploy to your account

1. Open a Snowsight SQL worksheet as ACCOUNTADMIN, paste [`sql/setup.sql`](sql/setup.sql) and run all. It reads the synthetic files from this public repository through a Git repository object, so there is nothing to upload. It is safe to re-run; if the role, warehouse, database or integration name is already taken by an object with a different owner, it stops at the first step with an error naming that object.
2. Create a key pair and register it on your user (commands in [`.env.example`](.env.example)).
3. Copy `.env.example` to `.env.local` and fill in `SNOWFLAKE_ACCOUNT`, `SNOWFLAKE_USERNAME` and `SNOWFLAKE_PRIVATE_KEY_PATH`. Keep `.env.local` and the key out of the repository (both are git-ignored).
4. Run `npm run dev` and switch the header to **Live**. The app connects as `REG_CHANGE_DEMO_ROLE` only.
5. To watch the task, copy the held-back notice onto the stage. Within about 5 minutes it appears at the top of the inbox, marked "via task":

   ```sql
   COPY FILES INTO @REG_CHANGE_DEMO.RCT.NOTICE_DOCS FROM @REG_CHANGE_DEMO.RCT.RCT_REPO/branches/main/data/incoming/;
   ALTER STAGE REG_CHANGE_DEMO.RCT.NOTICE_DOCS REFRESH;
   ```

6. When you're done, run [`sql/cleanup.sql`](sql/cleanup.sql).

Least-privilege path: setup uses ACCOUNTADMIN only for the account-level block (role, warehouse, database, API integration, CORTEX_USER and EXECUTE TASK grants). Everything else is created and owned by `REG_CHANGE_DEMO_ROLE`, and the app runs as that role with secondary roles off.

### Objects created

| Object | Name | Notes |
| --- | --- | --- |
| Role | `REG_CHANGE_DEMO_ROLE` | Owns everything below; granted `SNOWFLAKE.CORTEX_USER` and `EXECUTE TASK` |
| Warehouse | `REG_CHANGE_WH` | XSMALL, `AUTO_SUSPEND = 60` |
| Database | `REG_CHANGE_DEMO` | Schemas `RCT` (data, pipeline) and `APP` (decisions, gap updates) |
| API integration | `REG_CHANGE_GIT_API` | Read-only HTTPS access to `github.com/sfc-gh-ooral/` |
| Git repository | `RCT.RCT_REPO` | Clone of this repository |
| Stages | `RCT.RCT_SEED`, `RCT.NOTICE_DOCS` | Seed CSVs; incoming notices (directory table, server-side encryption) |
| Stream, task | `RCT.NOTICE_DOCS_STREAM`, `RCT.PROCESS_NOTICES_TASK` | Task runs every 5 minutes only when the stream has data |
| Procedure | `RCT.PROCESS_NEW_NOTICES` | The pipeline; resumable |
| Tables | `CONFIG`, `POLICIES`, `CONTROLS`, `OWNERS`, `NOTICE_FILES`, `PRIOR_GAPS`, `POLICY_VECTORS`, `CONTROL_VECTORS`, `NOTICE_QUEUE`, `NOTICES`, `OBLIGATIONS`, `OBLIGATION_MAP`, `GAPS`, `EXTRACTION_SCHEMA`, `APP.NOTICE_DECISIONS`, `APP.GAP_UPDATES` | |
| View | `RCT.RULEBOOK_CHUNKS` | Notice chunks, policies and controls |
| Cortex Search service | `RCT.RULEBOOK_SEARCH` | `TARGET_LAG = '1 hour'` |
| Cortex Agent | `RCT.RULEBOOK_AGENT` | One `cortex_search` tool |

### Expected cost and time

- **Setup:** 97 to 109 seconds per run in our tests (24 notices; latest run November 20, 2026: 101 seconds).
- **Warehouse:** 0.41 credits in total for three full setup runs plus app testing, measured with `WAREHOUSE_METERING_HISTORY`.
- **Cortex AI:** each setup run makes 24 AI_PARSE_DOCUMENT and 24 AI_EXTRACT calls, about 190 AI_EMBED calls on short texts, and about 70 AI_COMPLETE calls. Check your own usage in `SNOWFLAKE.ACCOUNT_USAGE.CORTEX_AISQL_USAGE_HISTORY` (it lags by a few hours). The Cortex Search service also bills for serving while it exists, so run cleanup when done.
- **App (live, measured):** screens load in 0.1 to 3 seconds; re-assessing a notice with AI_COMPLETE took a median 3.4 seconds; agent answers took a median 12.5 seconds (up to 17 seconds; 16.8 seconds in the November 20 run).
- **On-demand pipeline steps (live, measured November 20, 2026):** Extract again (AI_PARSE_DOCUMENT OCR + AI_EXTRACT on one PDF) took about 8 seconds; Re-map this obligation (AI_EMBED, VECTOR_COSINE_SIMILARITY, AI_COMPLETE) took 4 to 5 seconds. Both are read-only: they show fresh results next to what the pipeline stored and don't rewrite the tables. Re-mapping all 47 obligations returned the same verdict as the pipeline for every assessed one.
- **Task:** the held-back notice was processed in a 23-second task run, about 4 to 6 minutes after the file landed (4 minutes in the November 20 run).

## Known limitations

- The inbox, map and gap tracker show what the ingestion pipeline (stream + task) stored. The on-demand buttons let you watch each AI step run, but their results are not written back.
- Coverage verdicts and conflict checks are AI suggestions. On this synthetic set the pipeline found the four planted gaps and no others in our runs, but wording and borderline verdicts ("Partially meets") can vary between runs. An analyst must review each one.
- Each obligation is checked against its two closest policies and two closest controls. An obligation met by a policy that ranks lower is reported as not met.
- Overriding an AI dismissal records the analyst's decision; it does not re-run the coverage check for that notice's obligations (they stay "Not assessed").
- The policy library is 40 short synthetic policies split into sentences. Real libraries need document chunking, and low-similarity matches should be reviewed.
- Evidence links are stored as text and not fetched or validated beyond requiring `https://`. The example links point to `example.com`.
- The firm profile used for applicability is one paragraph in the `CONFIG` table.
- No row access or masking policies; every user of the app role sees every gap.

## Customize with Cortex Code

- "Load my policy library from `<stage or table>` and map it to these obligations. Show low-confidence matches (similarity under 0.55) for review before opening any gaps."
- "Add a regulator feed I download weekly into a stage, and have the task process only new files. Show me how to test it with one file first."
- "Export the gap tracker for my GRC tool: map the CSV export's columns to its import format."

For the full walkthrough, see [Build it with CoCo](BUILD-GUIDE.md#build-it-with-coco).

## How it works

- **Event-driven ingestion.** PDFs land on a stage; a stream and task run the `PROCESS_NEW_NOTICES` pipeline only when new files arrive.
- **Document AI.** `AI_PARSE_DOCUMENT` reads each notice, `AI_EXTRACT` pulls its numbered requirements, and `AI_COMPLETE` assesses applicability.
- **Mapping and gaps.** `AI_EMBED` and `VECTOR_COSINE_SIMILARITY` match obligations to policy sentences and controls; `AI_COMPLETE` judges coverage and conflicts, and gaps get an owner and due date.
- **Ask the rulebook.** A Cortex Agent answers over a Cortex Search service on notices, policies and controls, citing each source.
- **Split data layer.** Sample mode reads bundled JSON; Live mode calls `app/api` routes with bind variables, as `REG_CHANGE_DEMO_ROLE` only.

For the architecture, KPI definitions, and how to adapt the pack with Cortex Code, see [BUILD-GUIDE.md](BUILD-GUIDE.md).

## Repository layout

```text
app/, components/, lib/   Next.js app (Sample and Live modes)
BUILD-GUIDE.md            Architecture, KPIs, and how to adapt the pack
sql/setup.sql             Snowflake objects, pipeline, task, Cortex Search, agent
sql/cleanup.sql           Drops everything setup created
data/                     Synthetic notices (PDF), policies, controls; data/README.md lists the stories
scripts/                  Data generator, sample capture, hosted build, screenshots
docs/                     GitHub Pages guide (docs/DESIGN.md: design notes; docs/fonts: OFL fonts); docs/try/ is the hosted no-account example
```

To rebuild: `npm run generate-data` (Python 3 with reportlab), `npm run capture-sample` with Live mode running, `npm run build:example`, then `npm run capture`. `node scripts/check-contrast.mjs` checks the design tokens against WCAG AA.

## Work on this with Snowflake

<!-- [snow-packs:contact] -->
Your Snowflake account team can explore this use case with you, map it to your own data, and build it with you.

**[Email my account team](mailto:?subject=Snow%20Packs%3A%20Regulatory%20Change%20Tracker&body=Hi%2C%0A%0AWe%27d%20like%20to%20talk%20with%20our%20Snowflake%20account%20team%20about%20the%20Regulatory%20Change%20Tracker%20Snow%20Pack%3A%0Ahttps%3A%2F%2Fsfc-gh-ooral.github.io%2Fsnow-packs%2Fpacks%2Fregulatory-change-tracker%2F%0A%0AWhat%20we%27d%20like%20to%20do%20with%20it%3A%0A%0AWhere%20we%20are%20%28exploring%2C%20testing%20it%20in%20our%20account%2C%20or%20ready%20to%20build%20together%29%3A%0A%0AGood%20times%20to%20meet%3A%0A%0AThanks%2C)** (opens a pre-filled email you send from your own mail app). Not sure who your account team is? Email [oz.oral@snowflake.com](mailto:oz.oral@snowflake.com?subject=Snow%20Packs%3A%20Regulatory%20Change%20Tracker&body=Hi%2C%0A%0AWe%27d%20like%20to%20talk%20with%20our%20Snowflake%20account%20team%20about%20the%20Regulatory%20Change%20Tracker%20Snow%20Pack%3A%0Ahttps%3A%2F%2Fsfc-gh-ooral.github.io%2Fsnow-packs%2Fpacks%2Fregulatory-change-tracker%2F%0A%0AWhat%20we%27d%20like%20to%20do%20with%20it%3A%0A%0AWhere%20we%20are%20%28exploring%2C%20testing%20it%20in%20our%20account%2C%20or%20ready%20to%20build%20together%29%3A%0A%0AGood%20times%20to%20meet%3A%0A%0AThanks%2C) and we'll connect you.
<!-- [/snow-packs:contact] -->

## Deployment tracking

<!-- [snow-packs:tracking] -->
This pack labels what it runs and creates in your Snowflake account, so Snowflake can recognize Snow Packs deployments from standard account metadata. Nothing is sent anywhere, and the labels hold only the pack's name, version, and file: no data, user, or account details.

- Its SQL scripts set a query tag, `{"origin":"snow-packs","pack":"regulatory-change-tracker","version":"2026-11","event":"setup","script":"<file>"}` (the event is `setup`, `data`, `cleanup`, or `demo`), and unset it at the end.
- The databases, schemas, and warehouses it creates carry `[snow-packs:regulatory-change-tracker@2026-11]` in their comment.
- In live mode, the app's Snowflake sessions carry the same tag with `"event":"runtime"`.

To remove the labels, delete the lines between the `[snow-packs:tracking]` markers in the SQL scripts and the app's connection code.
<!-- [/snow-packs:tracking] -->

## License and disclaimer

Apache 2.0 (see [LICENSE](LICENSE)). This is an illustrative example provided as is. It is not an official Snowflake product, it isn't supported by Snowflake Support, and it contains no customer data. Review and test before any production use.

Owner: Oz Oral · Last reviewed: November 2026
