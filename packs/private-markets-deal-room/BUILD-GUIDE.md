# Build guide: Private Markets Deal Room

How the pack is put together, how its numbers are defined, and how to adapt it to your own funds and documents with Cortex Code (CoCo). Commands, objects, cost and limitations are in the [README](README.md); the synthetic data and planted stories are in [data/README.md](data/README.md).

## 1. Outcome and users

Private-markets teams get company results as PDF reports, covenants in credit agreements and deal history in IC memos. Most of what matters sits in files, not tables. This pack reads those files in Snowflake and puts the results next to fund and plan data.

| User | Uses it to | Decision |
|---|---|---|
| Deal team | Open a pipeline deal and see past deals with a similar thesis and their outcomes | Whether to push a deal to IC, and what to diligence |
| Portfolio operations | Watch covenant headroom and plan against actual for every holding, breaches first | Which companies need a call this week |
| Fund finance and IR | Check commitments, called capital, NAV, IRR and sector concentration | Whether a new deal fits the fund's limits |
| Partners | Ask a question in plain language and get an answer with the source files | Where to look next |

## 2. Architecture

```mermaid
flowchart LR
  subgraph Repo["Public Git repository"]
    CSV[CSVs] ; PDF[PDFs]
  end
  subgraph SF["PRIVATE_MARKETS_DEMO"]
    T[(Fund, LP, cash flow, KPI plan, deal tables)]
    S[["DEAL_DOCS stage<br/>directory table"]]
    P[DOC_TEXT / DOC_CHUNKS<br/>AI_PARSE_DOCUMENT]
    E[DOC_EXTRACT<br/>AI_EXTRACT + citations]
    V[Views: KPI_QUARTERLY, COVENANT_TERMS,<br/>COMPANY_MONITOR, FUND_METRICS,<br/>SECTOR_EXPOSURE, PIPELINE]
    CS{{DOC_SEARCH<br/>Cortex Search}}
    SV[/DEAL_ROOM_SV<br/>semantic view/]
    AG((DEAL_ROOM_AGENT<br/>Cortex Agent))
    U[["APP.UPLOADS stage"]]
  end
  CSV --> T
  PDF --> S --> P --> CS
  S --> E --> V
  T --> V --> SV --> AG
  CS --> AG
  App[Next.js app<br/>Sample / Live] --> V & CS & AG
  App -- PUT + AI_EXTRACT --> U
```

| Capability | Where it is used |
|---|---|
| Directory tables | `DIRECTORY(@DEAL_DOCS)` lists files for the AI functions and the Document intake list |
| AI_PARSE_DOCUMENT (OCR mode) | `DOC_TEXT`: full text of every PDF, chunked into `DOC_CHUNKS`; the app re-parses one file on re-extract and parses each upload |
| AI_EXTRACT with `citation => TRUE` (citations are Preview) | `DOC_EXTRACT` at setup; Re-extract and Upload run it live from the app, using the template for the document type in `EXTRACT_TEMPLATES` |
| SQL views | Plan against actual, covenant tests, fund metrics, sector exposure, pipeline |
| JavaScript UDF | `XIRR` for net IRR over dated cash flows |
| Cortex Search | `DOC_SEARCH` over document chunks: the agent's document tool, and Similar past deals (filtered to `doc_type = 'Deal memo'`) |
| Semantic view, Cortex Analyst | `DEAL_ROOM_SV`: funds, companies, quarterly KPIs, covenant status, exposure, pipeline, deal history |
| Cortex Agents | `DEAL_ROOM_AGENT` with two tools: Cortex Analyst on `DEAL_ROOM_SV` and Cortex Search on `DOC_SEARCH` |

**Access.** Setup creates `PMDR_DEMO_ROLE`, which owns only the pack's database and warehouse and holds `SNOWFLAKE.CORTEX_USER`. The app connects as that role with secondary roles off, and every statement uses bind variables. Uploads are limited to PDFs up to 4 MB, renamed to a random prefix plus a sanitized name, and stored on `APP.UPLOADS`.

**How a covenant is tested.** For each held company, `COMPANY_MONITOR` takes the latest extracted report (Q3 2026), divides net debt by LTM adjusted EBITDA, and divides LTM adjusted EBITDA by LTM cash interest. It compares both with the maximum leverage and minimum coverage extracted from the company's term sheet.

## 3. KPIs

| KPI | Definition | Formula | Source | Screen | On the synthetic data |
|---|---|---|---|---|---|
| Net IRR | Annualized return on LP cash flows, with NAV as terminal value | `XIRR` over calls (negative), distributions (positive) and NAV at `CONFIG.nav_date` | `FUND_CASHFLOWS`, `FUND_METRICS` | Funds and pipeline | Fund II 10.4%, Fund III 3.9%, Fund IV -0.8% |
| TVPI | Total value to paid-in capital | `(distributed + NAV) / called` | `FUND_METRICS` | Funds and pipeline | 1.69x, 1.20x, 0.99x |
| DPI | Distributions to paid-in capital | `distributed / called` | `FUND_METRICS` | Funds and pipeline | 1.25x for Fund II; 0.00x for III and IV |
| Sector share | Cost of held companies in a sector as a share of fund commitments | `SUM(cost_musd) / commitment_musd * 100`, over limit when above `sector_limit_pct` | `SECTOR_EXPOSURE` | Funds and pipeline | Healthcare Services 39.3% of Fund III (story 3) |
| Sector share if closed | Sector share if an open deal closed | `(sector cost + 0.45 * EV) / commitments * 100` | `PIPELINE` | Deal drawer | Project Wren takes Fund IV to 47.2% (story 4) |
| EBITDA vs plan | Actual quarterly EBITDA against budget | `(actual / plan - 1) * 100`; a miss is below -5% | `KPI_QUARTERLY` | Monitoring, company drawer | Brenvale -14.5% and -18.3% (story 1) |
| Plan status | Misses in the last two quarters with actuals | `MISSED TWICE` if 2, `MISSED ONCE` if 1 | `COMPANY_MONITOR` | Monitoring | 1 twice, 1 once |
| Net leverage | Net debt over LTM adjusted EBITDA, latest report | `net_debt_musd / ltm_ebitda_musd` | `COMPANY_MONITOR` | Monitoring | Ostrem 5.29x vs 5.00x max (story 2) |
| Interest coverage | LTM adjusted EBITDA over LTM cash interest | `ltm_ebitda_musd / ltm_interest_musd` | `COMPANY_MONITOR` | Monitoring | All above their minimums |
| Covenant status | Test result | `BREACH` if leverage above max or coverage below min; `WATCH` within 10% of either; else `OK` | `COMPANY_MONITOR` | Monitoring | 1 breach, 0 watch |
| Extraction accuracy | Reports where all five figures match the generator | Exact match within 0.05 on revenue, EBITDA, LTM EBITDA, net debt, LTM interest | `EXTRACTION_ACCURACY` | Monitoring | 28 of 28 |

## 4. Build it with CoCo

| Phase | Prompt | Done when |
|---|---|---|
| Understand | "Explain this pack's data model, the document flow from stage to `COMPANY_MONITOR`, and which objects the app reads. Don't change anything." | You can name the view behind each screen |
| Deploy as-is | "Run `sql/setup.sql` in my account, then show the three check queries at the end and compare them with BUILD-GUIDE section 3." | Your numbers match the KPI table |
| Map your documents | "Here are five of our quarterly company reports on a stage. Draft an `EXTRACT_TEMPLATES` row for them and run AI_EXTRACT on each, showing every field with its page box before you change any table." | Each field is found, with the right value, on every sample |
| Map your data | "Replace the synthetic fund, cash flow and plan tables with views over my development tables, using the worksheet in section 5. Propose least-privilege grants first." | Fund metrics reconcile to your last quarterly report |
| Adapt the KPIs | "Add my covenant definitions, including EBITDA add-backs and the test schedule, to `COMPANY_MONITOR`, and change the miss threshold to my policy." | Monitoring flags the same breaches as your compliance certificates |
| Keep it current | "Add a stream on the `DEAL_DOCS` directory table and a task that parses, extracts and indexes new files." | A new PDF shows up on the monitoring screen without rerunning setup |
| Validate | "Build a check that compares extracted figures with a sample I keyed by hand, and list every mismatch." | Mismatches are understood and accepted |

## 5. Map your data

| Pack table or column | Meaning | Your source | Notes |
|---|---|---|---|
| `FUNDS.commitment_musd`, `sector_limit_pct` | Fund size and concentration limit | Fund admin, LPA | Limit basis (commitments or NAV) must match your LPA |
| `CAPITAL_CALLS.call_date`, `amount_musd` | LP paid-in capital | Fund admin cash ledger | Include fees if your IRR is net |
| `DISTRIBUTIONS.distribution_date`, `amount_musd` | Cash returned to LPs | Fund admin cash ledger | |
| `FUND_NAV_QUARTERLY.nav_musd` | Fund NAV | Valuation reports | Set `CONFIG.nav_date` to the latest |
| `PORTFOLIO_COMPANIES.cost_musd`, `sector`, `status` | Holdings | Portfolio monitoring system | Use your own sector taxonomy |
| `COMPANY_KPIS_QUARTERLY.plan_*`, `actual_*` | Budget and reported actuals | Board packs, portfolio system | Leave actuals empty where they only come from PDFs |
| `DOCUMENTS.doc_type`, `company_id`, `fiscal_quarter` | File metadata | Document management system or a naming rule | Drives which template AI_EXTRACT uses |
| `EXTRACT_TEMPLATES.template` | Questions per document type | Your KPI and covenant templates | One question per field, phrased like the document |
| `DEALS.stage`, `outcome` | Pipeline and history | CRM or deal tracker | `outcome` is what the agent uses for "how did it turn out" |

## 6. Validate

- **Reconcile fund metrics** with your last quarterly LP report: called, distributed, NAV, TVPI and DPI should match to rounding. IRR will differ if your report includes carry or uses a different terminal date; see the README limitations.
- **Check extraction** with a keyed sample, like `REPORT_VALUES_KEYED` here, and look at the page boxes in Document intake for every field that disagrees.
- **Check covenants** against your last compliance certificates. Differences usually come from EBITDA add-backs or a different net debt definition.
- **Test the agent** with questions whose answers you know, and confirm each answer cites the right file. Answers vary between runs; treat them as a starting point, not a filing.
- **Before anyone relies on it**, confirm that the pack role only sees the documents and tables it should, and that uploads land on a stage you control.
