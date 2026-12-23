# Cyber Risk Copilot

A Snow Packs example: ask plain-English questions about cyber posture and get answers backed by governed data and policy documents.

**Landing page:** https://sfc-gh-ooral.github.io/snow-packs/packs/cyber-risk-copilot/ · **Try it in your browser:** https://sfc-gh-ooral.github.io/snow-packs/packs/cyber-risk-copilot/try/

> **Illustrative example.** All data is synthetic. The logic is illustrative and is not production, security, or compliance advice. This is not an official Snowflake product and is not supported by Snowflake Support. Provided as is under Apache 2.0.

Owner: Siddharth Prasad · Last reviewed: November 2026

## What you get

A three-page Streamlit app:

| Page | What it shows | Snowflake capability (live mode) |
| --- | --- | --- |
| Posture overview | Open findings, open critical, SLA breach rate, age, trends | Semantic view computes the headline numbers |
| Services and findings | Services ranked by open critical findings; drill into a priority list | Standard tables |
| Ask the copilot | Chat that answers data questions and quotes policy text | Cortex Agent, Cortex Analyst, Cortex Search |

The app runs in two modes from the same code:

- **Sample data (default):** no Snowflake account, no credentials. Chat answers are templated from the bundled data and labelled **Sample AI response**.
- **Snowflake:** the same app reads the tables the setup scripts create and calls a real Cortex Agent.

## Try it in your browser

https://sfc-gh-ooral.github.io/snow-packs/packs/cyber-risk-copilot/try/ is a static, no-install version of the three screens on the same synthetic data. It has no external dependencies. `try/build_data.py` regenerates `try/data.js` from the app's own analytics and sample answers, so its numbers match the Streamlit app:

```bash
python3 try/build_data.py
```

## Quick start (no Snowflake account)

Prerequisite: Python 3 with `pip`. About 5 minutes.

```bash
git clone https://github.com/sfc-gh-ooral/snow-packs
cd snow-packs/packs/cyber-risk-copilot
python3 -m venv .venv && source .venv/bin/activate
pip install -r app/requirements.txt
streamlit run app/streamlit_app.py
```

Open the URL Streamlit prints. Use the suggested questions on the **Ask the copilot** page.

## Run against Snowflake

### Prerequisites

- A Snowflake account with Cortex Analyst, Cortex Search and Cortex Agents available in its region. Edition: Standard works for the tables and semantic view; check the documentation for the Cortex features in your region.
- A role that can create roles, warehouses and databases (for example `ACCOUNTADMIN`) for the one-time setup in `01_setup.sql`. Everything after that runs as a dedicated least-privilege role, `CYBER_COPILOT_ROLE`.
- A Snowflake connection configured for the Snowflake connector or CLI.

### Steps

1. Run the scripts in `sql/` in order, in one worksheet or notebook:
   `01_setup.sql`, `02_data.sql`, `03_semantic_view.sql`, `04_search_agent.sql`.
2. Install the live-mode packages: `pip install "snowflake-connector-python[pandas]" requests`.
3. Start the app against your connection:

   ```bash
   SNOWFLAKE_CONNECTION_NAME=<your_connection> CYBER_COPILOT_MODE=live streamlit run app/streamlit_app.py
   ```

   You can also switch **Data source** to **Snowflake** in the sidebar.
4. To run inside Snowflake, create a Streamlit in Snowflake app from the files in `app/` using the `CYBER_COPILOT_WH` warehouse and the `CYBER_COPILOT_ROLE` role.

### What gets created

| Object | Name |
| --- | --- |
| Role | `CYBER_COPILOT_ROLE` |
| Warehouse | `CYBER_COPILOT_WH` (XSMALL, 60 second auto-suspend) |
| Database / schema | `CYBER_RISK_COPILOT.DATA` |
| Tables | `TEAMS`, `SERVICES`, `ASSETS`, `FINDINGS`, `POLICY_DOCS` |
| Semantic view | `CYBER_POSTURE` |
| Cortex Search service | `POLICY_SEARCH` |
| Cortex Agent | `CYBER_RISK_COPILOT_AGENT` |

### Cost and time

Setup takes a few minutes. Compute is one XSMALL warehouse that suspends after 60 seconds, plus the Cortex Search service and the model usage of agent questions. Expect a small amount of credits for an evaluation; the exact figure depends on your account and how many questions you ask.

### Cleanup

Run `sql/99_cleanup.sql`. It drops the database (and everything in it), the warehouse and the role.

## The data

`data/generate_data.py` produces everything with a fixed seed, so numbers are identical on every run: 1,400 findings, 221 assets, 24 business services, 8 teams and 10 policy documents. All names are invented. The reporting date is fixed at 1 November 2026.

```bash
python3 data/generate_data.py   # rewrites data/*.csv and sql/02_data.sql
```

## Refresh the screenshots

`docs/capture_screenshots.py` runs the app in sample mode in headless Chromium at a fixed 1600×1000 viewport and rewrites the landing-page images (`docs/images/*.png`, 2000×1250) and catalog card images (`docs/images/card/*.jpg`, 960×600). It needs no Snowflake account.

```bash
pip install playwright pillow && python -m playwright install chromium
python docs/capture_screenshots.py
```

`docs/images/copilot-live.png` shows a real Cortex Agent answer, so it was captured by hand in live mode and is not regenerated by the script.

## Known limitations

- Tested in November 2026 on one AWS US West 2 account with Snowflake CLI 3.31, Streamlit 1.67 and Python 3.15: setup, data load, semantic view, search service, agent, the app in both modes, and cleanup.
- Sample mode answers only the suggested questions and a few keyword matches; it is not a language model.
- The priority score on the findings page is a simple illustrative formula.
- Live mode parses the agent's REST response generically; if Cortex Agents change their response format, `app/snowflake_backend.py` may need an update.
- The headline numbers in live mode come from the semantic view; the charts and tables are computed in the app from the same tables.

## Customize with Cortex Code

Try prompts like these in Cortex Code, opened on this repository:

- "Explain this pack's data model and map it to my schema without changing any objects."
- "Replace the synthetic data with my development tables. Propose least-privilege access and a validation plan first."
- "Adjust the SLA days and the priority score weights for my remediation policy, and explain the trade-offs."

## Layout

```text
index.html, css/        GitHub Pages landing page
try/                    Hosted no-install example (static HTML/JS + generated data.js)
app/                    Streamlit app (sample-data and Snowflake modes)
sql/                    Setup, synthetic data, semantic view, search + agent, cleanup
data/                   Synthetic CSVs and the generator
docs/images/            App screenshots used by the landing page
```

## Work on this with Snowflake

<!-- [snow-packs:contact] -->
Your Snowflake account team can explore this use case with you, map it to your own data, and build it with you.

**[Email my account team](mailto:?subject=Snow%20Packs%3A%20Cyber%20Risk%20Copilot&body=Hi%2C%0A%0AWe%27d%20like%20to%20talk%20with%20our%20Snowflake%20account%20team%20about%20the%20Cyber%20Risk%20Copilot%20Snow%20Pack%3A%0Ahttps%3A%2F%2Fsfc-gh-ooral.github.io%2Fsnow-packs%2Fpacks%2Fcyber-risk-copilot%2F%0A%0AWhat%20we%27d%20like%20to%20do%20with%20it%3A%0A%0AWhere%20we%20are%20%28exploring%2C%20testing%20it%20in%20our%20account%2C%20or%20ready%20to%20build%20together%29%3A%0A%0AGood%20times%20to%20meet%3A%0A%0AThanks%2C)** (opens a pre-filled email you send from your own mail app). Not sure who your account team is? Email [oz.oral@snowflake.com](mailto:oz.oral@snowflake.com?subject=Snow%20Packs%3A%20Cyber%20Risk%20Copilot&body=Hi%2C%0A%0AWe%27d%20like%20to%20talk%20with%20our%20Snowflake%20account%20team%20about%20the%20Cyber%20Risk%20Copilot%20Snow%20Pack%3A%0Ahttps%3A%2F%2Fsfc-gh-ooral.github.io%2Fsnow-packs%2Fpacks%2Fcyber-risk-copilot%2F%0A%0AWhat%20we%27d%20like%20to%20do%20with%20it%3A%0A%0AWhere%20we%20are%20%28exploring%2C%20testing%20it%20in%20our%20account%2C%20or%20ready%20to%20build%20together%29%3A%0A%0AGood%20times%20to%20meet%3A%0A%0AThanks%2C) and we'll connect you.
<!-- [/snow-packs:contact] -->

## Deployment tracking

<!-- [snow-packs:tracking] -->
This pack labels what it runs and creates in your Snowflake account, so Snowflake can recognize Snow Packs deployments from standard account metadata. Nothing is sent anywhere, and the labels hold only the pack's name, version, and file: no data, user, or account details.

- Its SQL scripts set a query tag, `{"origin":"snow-packs","pack":"cyber-risk-copilot","version":"2026-11","event":"setup","script":"<file>"}` (the event is `setup`, `data`, `cleanup`, or `demo`), and unset it at the end.
- The databases, schemas, and warehouses it creates carry `[snow-packs:cyber-risk-copilot@2026-11]` in their comment.
- In live mode, the app's Snowflake sessions carry the same tag with `"event":"runtime"`.

To remove the labels, delete the lines between the `[snow-packs:tracking]` markers in the SQL scripts and the app's connection code.
<!-- [/snow-packs:tracking] -->

## License

Apache 2.0. See `LICENSE`.
