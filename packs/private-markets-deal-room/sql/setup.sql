-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"private-markets-deal-room","version":"2026-12","event":"setup","script":"sql/setup.sql"}';
-- [/snow-packs:tracking]
-- =============================================================================
-- Private Markets Deal Room: setup
-- Runs top to bottom in one Snowsight worksheet (no find-and-replace) as ACCOUNTADMIN,
-- or as any role that can create roles, warehouses, databases, and API integrations.
--
-- Requirements: Cortex AI functions (AI_PARSE_DOCUMENT, AI_EXTRACT), Cortex Search,
-- Cortex Analyst, and Cortex Agents available in your region (or cross-region inference
-- enabled). Any edition. All data and documents are synthetic.
--
-- Creates (and changes nothing that already exists):
--   role        PMDR_DEMO_ROLE (least privilege: owns only the objects below)
--   warehouse   PMDR_WH (XSMALL, AUTO_SUSPEND = 60)
--   database    PRIVATE_MARKETS_DEMO (schemas DEALS and APP)
--   integration PMDR_GIT_API (read-only access to the public example repository)
-- Remove everything with sql/cleanup.sql.
-- =============================================================================

-- 1. Role, warehouse, database ------------------------------------------------
USE ROLE ACCOUNTADMIN;
SET my_user = CURRENT_USER();

CREATE ROLE IF NOT EXISTS PMDR_DEMO_ROLE COMMENT = 'Private Markets Deal Room example (synthetic data)';
GRANT ROLE PMDR_DEMO_ROLE TO ROLE SYSADMIN;
GRANT ROLE PMDR_DEMO_ROLE TO USER IDENTIFIER($my_user);

CREATE WAREHOUSE IF NOT EXISTS PMDR_WH
  WAREHOUSE_SIZE = XSMALL AUTO_SUSPEND = 60 AUTO_RESUME = TRUE INITIALLY_SUSPENDED = TRUE
  COMMENT = 'Private Markets Deal Room example [snow-packs:private-markets-deal-room@2026-12]';
GRANT OWNERSHIP ON WAREHOUSE PMDR_WH TO ROLE PMDR_DEMO_ROLE;

CREATE DATABASE IF NOT EXISTS PRIVATE_MARKETS_DEMO COMMENT = 'Private Markets Deal Room example (synthetic data) [snow-packs:private-markets-deal-room@2026-12]';
GRANT OWNERSHIP ON DATABASE PRIVATE_MARKETS_DEMO TO ROLE PMDR_DEMO_ROLE;

-- Cortex AI functions, Cortex Search, Cortex Analyst, and Cortex Agents.
GRANT DATABASE ROLE SNOWFLAKE.CORTEX_USER TO ROLE PMDR_DEMO_ROLE;

-- Read-only access to the public GitHub repository that holds the synthetic files.
CREATE API INTEGRATION IF NOT EXISTS PMDR_GIT_API
  API_PROVIDER = git_https_api
  API_ALLOWED_PREFIXES = ('https://github.com/sfc-gh-ooral/')
  ENABLED = TRUE
  COMMENT = 'Private Markets Deal Room example: public repository, no secret';
GRANT USAGE ON INTEGRATION PMDR_GIT_API TO ROLE PMDR_DEMO_ROLE;

-- Everything below runs as the least-privilege role.
USE ROLE PMDR_DEMO_ROLE;
USE WAREHOUSE PMDR_WH;
USE DATABASE PRIVATE_MARKETS_DEMO;
CREATE SCHEMA IF NOT EXISTS DEALS COMMENT = 'Funds, holdings, pipeline, documents, extraction, monitoring [snow-packs:private-markets-deal-room@2026-12]';
CREATE SCHEMA IF NOT EXISTS APP   COMMENT = 'Documents uploaded through the app and their extraction results [snow-packs:private-markets-deal-room@2026-12]';
USE SCHEMA DEALS;

-- 2. Load synthetic files from the repository ----------------------------------
CREATE OR REPLACE GIT REPOSITORY PMDR_REPO
  API_INTEGRATION = PMDR_GIT_API
  ORIGIN = 'https://github.com/sfc-gh-ooral/snow-packs.git';

CREATE STAGE IF NOT EXISTS PMDR_DATA COMMENT = 'Synthetic CSVs';
COPY FILES INTO @PMDR_DATA FROM @PMDR_REPO/branches/main/data/csv/;

-- Deal documents: quarterly company reports, credit term sheets, and IC memos (PDF).
-- Server-side encryption and a directory table are required for the AI file functions.
CREATE STAGE IF NOT EXISTS DEAL_DOCS
  DIRECTORY = (ENABLE = TRUE) ENCRYPTION = (TYPE = 'SNOWFLAKE_SSE')
  COMMENT = 'Synthetic deal room PDFs';
COPY FILES INTO @DEAL_DOCS FROM @PMDR_REPO/branches/main/data/docs/;
ALTER STAGE DEAL_DOCS REFRESH;

CREATE OR REPLACE FILE FORMAT PMDR_CSV TYPE = CSV SKIP_HEADER = 1 FIELD_OPTIONALLY_ENCLOSED_BY = '"' COMPRESSION = GZIP EMPTY_FIELD_AS_NULL = TRUE;

CREATE OR REPLACE TABLE FUNDS (fund_id STRING, fund_name STRING, vintage NUMBER, commitment_musd NUMBER(10,1), strategy STRING, status STRING, sector_limit_pct NUMBER(5,1));
CREATE OR REPLACE TABLE LP_COMMITMENTS (fund_id STRING, lp_id STRING, lp_name STRING, lp_type STRING, commitment_musd NUMBER(10,1));
CREATE OR REPLACE TABLE CAPITAL_CALLS (call_id STRING, fund_id STRING, call_date DATE, amount_musd NUMBER(12,3), purpose STRING);
CREATE OR REPLACE TABLE DISTRIBUTIONS (distribution_id STRING, fund_id STRING, distribution_date DATE, amount_musd NUMBER(12,3), source STRING);
CREATE OR REPLACE TABLE FUND_NAV_QUARTERLY (fund_id STRING, quarter_end DATE, nav_musd NUMBER(12,3));
CREATE OR REPLACE TABLE PORTFOLIO_COMPANIES (company_id STRING, company_name STRING, fund_id STRING, sector STRING, headquarters STRING, description STRING,
  invested_date DATE, cost_musd NUMBER(10,1), status STRING, exit_date DATE, realized_musd NUMBER(12,3), fair_value_musd NUMBER(12,3));
-- Plan for every quarter; actuals only where the portfolio system has them (through Q1 2026).
CREATE OR REPLACE TABLE COMPANY_KPIS_QUARTERLY (company_id STRING, fiscal_quarter STRING, quarter_end DATE, plan_revenue_musd NUMBER(10,1), plan_ebitda_musd NUMBER(10,1),
  actual_revenue_musd NUMBER(10,1), actual_ebitda_musd NUMBER(10,1), source_system STRING);
CREATE OR REPLACE TABLE DEALS (deal_id STRING, project_name STRING, target_name STRING, sector STRING, stage STRING, fund_id STRING, ev_musd NUMBER(10,0),
  entry_multiple NUMBER(5,1), entered_date DATE, status_date DATE, company_id STRING, outcome STRING);
CREATE OR REPLACE TABLE DOCUMENTS (file_name STRING, doc_type STRING, company_id STRING, deal_id STRING, fund_id STRING, fiscal_quarter STRING, doc_date DATE, title STRING);
-- The generator's own report values, kept only to measure extraction accuracy (see README).
CREATE OR REPLACE TABLE REPORT_VALUES_KEYED (company_id STRING, fiscal_quarter STRING, revenue_musd NUMBER(10,1), ebitda_musd NUMBER(10,1), ltm_ebitda_musd NUMBER(10,1), net_debt_musd NUMBER(10,1), ltm_interest_musd NUMBER(10,1));

COPY INTO FUNDS                  FROM @PMDR_DATA/funds.csv.gz                  FILE_FORMAT = (FORMAT_NAME = PMDR_CSV);
COPY INTO LP_COMMITMENTS         FROM @PMDR_DATA/lp_commitments.csv.gz         FILE_FORMAT = (FORMAT_NAME = PMDR_CSV);
COPY INTO CAPITAL_CALLS          FROM @PMDR_DATA/capital_calls.csv.gz          FILE_FORMAT = (FORMAT_NAME = PMDR_CSV);
COPY INTO DISTRIBUTIONS          FROM @PMDR_DATA/distributions.csv.gz          FILE_FORMAT = (FORMAT_NAME = PMDR_CSV);
COPY INTO FUND_NAV_QUARTERLY     FROM @PMDR_DATA/fund_nav_quarterly.csv.gz     FILE_FORMAT = (FORMAT_NAME = PMDR_CSV);
COPY INTO PORTFOLIO_COMPANIES    FROM @PMDR_DATA/portfolio_companies.csv.gz    FILE_FORMAT = (FORMAT_NAME = PMDR_CSV);
COPY INTO COMPANY_KPIS_QUARTERLY FROM @PMDR_DATA/company_kpis_quarterly.csv.gz FILE_FORMAT = (FORMAT_NAME = PMDR_CSV);
COPY INTO DEALS                  FROM @PMDR_DATA/deals.csv.gz                  FILE_FORMAT = (FORMAT_NAME = PMDR_CSV);
COPY INTO DOCUMENTS              FROM @PMDR_DATA/documents.csv.gz              FILE_FORMAT = (FORMAT_NAME = PMDR_CSV);
COPY INTO REPORT_VALUES_KEYED    FROM @PMDR_DATA/report_values_keyed.csv.gz    FILE_FORMAT = (FORMAT_NAME = PMDR_CSV);

-- Reporting date for every "as of" figure.
CREATE OR REPLACE TABLE CONFIG (as_of_date DATE, nav_date DATE);
INSERT INTO CONFIG VALUES ('2026-11-30', '2026-09-30');

-- 3. Document AI --------------------------------------------------------------
-- 3a. Full text of every PDF with AI_PARSE_DOCUMENT (OCR mode: fast text for search), from the directory table.
CREATE OR REPLACE TABLE DOC_TEXT AS
SELECT d.relative_path AS file_name,
       AI_PARSE_DOCUMENT(TO_FILE('@DEAL_DOCS', d.relative_path), {'mode': 'OCR'}):content::STRING AS content
FROM DIRECTORY(@DEAL_DOCS) d;

-- Chunks for Cortex Search, with document metadata as filterable attributes.
CREATE OR REPLACE TABLE DOC_CHUNKS AS
SELECT t.file_name, m.title, m.doc_type, m.fund_id, m.deal_id, m.company_id,
       COALESCE(pc.company_name, dl.target_name) AS company_name, m.fiscal_quarter, m.doc_date,
       c.index AS chunk_no, c.value::STRING AS chunk
FROM DOC_TEXT t
JOIN DOCUMENTS m ON m.file_name = t.file_name
LEFT JOIN PORTFOLIO_COMPANIES pc ON pc.company_id = m.company_id
LEFT JOIN DEALS dl ON dl.deal_id = m.deal_id,
LATERAL FLATTEN(input => SNOWFLAKE.CORTEX.SPLIT_TEXT_RECURSIVE_CHARACTER(t.content, 'none', 1400, 150)) c;

-- 3b. Fields from each document type with AI_EXTRACT. citation => TRUE (a Preview option) returns the page box of each answer.
CREATE OR REPLACE TABLE EXTRACT_TEMPLATES (doc_type STRING, template VARIANT);
INSERT INTO EXTRACT_TEMPLATES
SELECT 'Quarterly report', PARSE_JSON('{
  "company": "What is the company name?",
  "quarter_end": "What is the quarter end date?",
  "revenue": "What is revenue for the quarter, in USD millions?",
  "ebitda": "What is adjusted EBITDA for the quarter, in USD millions?",
  "ltm_ebitda": "What is LTM adjusted EBITDA, in USD millions?",
  "net_debt": "What is net debt at period end, in USD millions?",
  "cash": "What is cash and equivalents, in USD millions?",
  "ltm_interest": "What is LTM cash interest expense, in USD millions?",
  "headcount": "What is period-end headcount?",
  "commentary": "Summarize the management commentary in one sentence."}')
UNION ALL SELECT 'Term sheet', PARSE_JSON('{
  "borrower": "Who is the borrower?",
  "term_loan": "What is the term loan amount?",
  "revolver": "What is the revolving credit facility amount?",
  "maturity": "What is the term loan maturity date?",
  "pricing": "What is the pricing (interest margin)?",
  "max_net_leverage": "What is the maximum total net leverage ratio, as a number of times?",
  "min_interest_coverage": "What is the minimum interest coverage ratio, as a number of times?",
  "equity_cure": "What are the equity cure rights?"}')
UNION ALL SELECT 'Deal memo', PARSE_JSON('{
  "project": "What is the project name?",
  "target": "What is the target company?",
  "sector": "What is the sector?",
  "enterprise_value": "What is the enterprise value?",
  "entry_multiple": "What is the entry multiple?",
  "leverage": "What is the proposed leverage at close?",
  "equity": "What is the equity investment?",
  "thesis": "Summarize the investment thesis in one sentence.",
  "key_risks": "List the key risks in one sentence."}');

CREATE OR REPLACE TABLE DOC_EXTRACT (file_name STRING, doc_type STRING, result VARIANT, extracted_at TIMESTAMP_NTZ DEFAULT SYSDATE());
INSERT INTO DOC_EXTRACT (file_name, doc_type, result)
SELECT m.file_name, m.doc_type,
       AI_EXTRACT(file => TO_FILE('@DEAL_DOCS', m.file_name), responseFormat => t.template, citation => TRUE)
FROM DOCUMENTS m JOIN EXTRACT_TEMPLATES t ON t.doc_type = m.doc_type
JOIN DIRECTORY(@DEAL_DOCS) d ON d.relative_path = m.file_name;

-- Turns "$10.6M", "5.00x" or "1,024" into a number.
CREATE OR REPLACE FUNCTION TO_NUM(s STRING) RETURNS FLOAT AS
$$ TRY_TO_DOUBLE(REGEXP_SUBSTR(REPLACE(s, ',', ''), '-?[0-9]+(\\.[0-9]+)?')) $$;

-- 4. Monitoring views ---------------------------------------------------------
-- Extracted company-report figures, typed.
CREATE OR REPLACE VIEW REPORTED_KPIS AS
SELECT m.company_id, m.fiscal_quarter, m.file_name,
       TO_NUM(e.result:response:revenue::STRING) AS revenue_musd,
       TO_NUM(e.result:response:ebitda::STRING) AS ebitda_musd,
       TO_NUM(e.result:response:ltm_ebitda::STRING) AS ltm_ebitda_musd,
       TO_NUM(e.result:response:net_debt::STRING) AS net_debt_musd,
       TO_NUM(e.result:response:cash::STRING) AS cash_musd,
       TO_NUM(e.result:response:ltm_interest::STRING) AS ltm_interest_musd,
       TO_NUM(e.result:response:headcount::STRING) AS headcount,
       e.result:response:commentary::STRING AS commentary
FROM DOC_EXTRACT e JOIN DOCUMENTS m ON m.file_name = e.file_name
WHERE m.doc_type = 'Quarterly report';

-- Plan versus actual per company and quarter. Actuals come from the portfolio system where it has them,
-- otherwise from the company report extracted above.
CREATE OR REPLACE VIEW KPI_QUARTERLY AS
SELECT k.company_id, pc.company_name, pc.fund_id, pc.sector, k.fiscal_quarter, k.quarter_end,
       k.plan_revenue_musd, k.plan_ebitda_musd,
       COALESCE(k.actual_revenue_musd, r.revenue_musd) AS actual_revenue_musd,
       COALESCE(k.actual_ebitda_musd, r.ebitda_musd) AS actual_ebitda_musd,
       ROUND((COALESCE(k.actual_ebitda_musd, r.ebitda_musd) / k.plan_ebitda_musd - 1) * 100, 1) AS ebitda_vs_plan_pct,
       ROUND((COALESCE(k.actual_revenue_musd, r.revenue_musd) / k.plan_revenue_musd - 1) * 100, 1) AS revenue_vs_plan_pct,
       IFF(k.actual_ebitda_musd IS NOT NULL, k.source_system, 'Company report (AI_EXTRACT)') AS actual_source,
       r.file_name AS source_file,
       (COALESCE(k.actual_ebitda_musd, r.ebitda_musd) / k.plan_ebitda_musd - 1) < -0.05 AS missed_ebitda_plan
FROM COMPANY_KPIS_QUARTERLY k
JOIN PORTFOLIO_COMPANIES pc ON pc.company_id = k.company_id
LEFT JOIN REPORTED_KPIS r ON r.company_id = k.company_id AND r.fiscal_quarter = k.fiscal_quarter;

-- Covenants from the extracted term sheets.
CREATE OR REPLACE VIEW COVENANT_TERMS AS
SELECT m.company_id, m.file_name,
       TO_NUM(e.result:response:max_net_leverage::STRING) AS max_net_leverage,
       TO_NUM(e.result:response:min_interest_coverage::STRING) AS min_interest_coverage,
       e.result:response:term_loan::STRING AS term_loan, e.result:response:maturity::STRING AS maturity,
       e.result:response:pricing::STRING AS pricing
FROM DOC_EXTRACT e JOIN DOCUMENTS m ON m.file_name = e.file_name
WHERE m.doc_type = 'Term sheet';

-- Latest-quarter covenant tests, computed from extracted report figures, and plan streaks.
CREATE OR REPLACE VIEW COMPANY_MONITOR AS
WITH latest AS (
  SELECT r.* FROM REPORTED_KPIS r
  QUALIFY ROW_NUMBER() OVER (PARTITION BY r.company_id ORDER BY r.fiscal_quarter DESC) = 1),
q AS (
  SELECT company_id, fiscal_quarter, missed_ebitda_plan, ebitda_vs_plan_pct,
         ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY fiscal_quarter DESC) AS rn
  FROM KPI_QUARTERLY WHERE actual_ebitda_musd IS NOT NULL),
streak AS (
  SELECT company_id,
         MAX(IFF(rn = 1, ebitda_vs_plan_pct, NULL)) AS last_q_ebitda_vs_plan_pct,
         MAX(IFF(rn = 2, ebitda_vs_plan_pct, NULL)) AS prior_q_ebitda_vs_plan_pct,
         COUNT_IF(rn <= 2 AND missed_ebitda_plan) AS misses_last_2q
  FROM q GROUP BY company_id),
t AS (
  SELECT pc.company_id, pc.company_name, pc.fund_id, f.fund_name, pc.sector, pc.cost_musd, pc.fair_value_musd,
         l.fiscal_quarter AS test_quarter, l.file_name AS report_file, l.net_debt_musd, l.ltm_ebitda_musd, l.ltm_interest_musd, l.commentary,
         ROUND(l.net_debt_musd / NULLIF(l.ltm_ebitda_musd, 0), 2) AS net_leverage,
         ROUND(l.ltm_ebitda_musd / NULLIF(l.ltm_interest_musd, 0), 2) AS interest_coverage,
         c.max_net_leverage, c.min_interest_coverage, c.file_name AS term_sheet_file,
         s.last_q_ebitda_vs_plan_pct, s.prior_q_ebitda_vs_plan_pct, s.misses_last_2q
  FROM PORTFOLIO_COMPANIES pc
  JOIN FUNDS f ON f.fund_id = pc.fund_id
  JOIN latest l ON l.company_id = pc.company_id
  LEFT JOIN COVENANT_TERMS c ON c.company_id = pc.company_id
  LEFT JOIN streak s ON s.company_id = pc.company_id
  WHERE pc.status = 'Held')
SELECT t.*,
       ROUND((max_net_leverage - net_leverage) / NULLIF(max_net_leverage, 0) * 100, 1) AS leverage_headroom_pct,
       ROUND((interest_coverage - min_interest_coverage) / NULLIF(min_interest_coverage, 0) * 100, 1) AS coverage_headroom_pct,
       CASE WHEN net_leverage > max_net_leverage OR interest_coverage < min_interest_coverage THEN 'BREACH'
            WHEN net_leverage > 0.9 * max_net_leverage OR interest_coverage < 1.1 * min_interest_coverage THEN 'WATCH'
            ELSE 'OK' END AS covenant_status,
       CASE WHEN misses_last_2q >= 2 THEN 'MISSED TWICE' WHEN misses_last_2q = 1 THEN 'MISSED ONCE' ELSE 'ON PLAN' END AS plan_status,
       CASE WHEN net_leverage > max_net_leverage OR interest_coverage < min_interest_coverage THEN 1
            WHEN misses_last_2q >= 2 THEN 2
            WHEN misses_last_2q = 1 OR net_leverage > 0.9 * max_net_leverage OR interest_coverage < 1.1 * min_interest_coverage THEN 3
            ELSE 4 END AS severity_rank
FROM t;

-- Extraction accuracy against the generator's own values (synthetic data only).
CREATE OR REPLACE VIEW EXTRACTION_ACCURACY AS
SELECT COUNT(*) AS reports,
       COUNT_IF(ABS(r.revenue_musd - k.revenue_musd) < 0.05 AND ABS(r.ebitda_musd - k.ebitda_musd) < 0.05 AND ABS(r.ltm_ebitda_musd - k.ltm_ebitda_musd) < 0.05
                AND ABS(r.net_debt_musd - k.net_debt_musd) < 0.05 AND ABS(r.ltm_interest_musd - k.ltm_interest_musd) < 0.05) AS reports_all_fields_exact
FROM REPORTED_KPIS r JOIN REPORT_VALUES_KEYED k ON k.company_id = r.company_id AND k.fiscal_quarter = r.fiscal_quarter;

-- 5. Fund metrics -------------------------------------------------------------
-- XIRR over dated cash flows (Newton's method with a bisection fallback). Input: [{"d":"YYYY-MM-DD","a":amount}, ...].
CREATE OR REPLACE FUNCTION XIRR(FLOWS ARRAY) RETURNS FLOAT LANGUAGE JAVASCRIPT AS
$$
  const f = FLOWS.map(x => ({ t: Date.parse(x.d) / 864e5, a: Number(x.a) })).sort((p, q) => p.t - q.t);
  if (!f.length) return null;
  const t0 = f[0].t;
  const npv = r => f.reduce((s, x) => s + x.a / Math.pow(1 + r, (x.t - t0) / 365), 0);
  let lo = -0.99, hi = 5, flo = npv(lo), fhi = npv(hi);
  if (flo * fhi > 0) return null;
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2, fm = npv(mid); if (Math.abs(fm) < 1e-9) return mid; if (flo * fm < 0) { hi = mid; fhi = fm; } else { lo = mid; flo = fm; } }
  return (lo + hi) / 2;
$$;

-- LP-perspective cash flows: calls out, distributions in, latest NAV as the terminal value.
CREATE OR REPLACE VIEW FUND_CASHFLOWS AS
SELECT fund_id, call_date AS flow_date, -amount_musd AS amount_musd, 'Capital call' AS flow_type, purpose AS detail FROM CAPITAL_CALLS
UNION ALL SELECT fund_id, distribution_date, amount_musd, 'Distribution', source FROM DISTRIBUTIONS
UNION ALL SELECT n.fund_id, n.quarter_end, n.nav_musd, 'NAV (terminal value)', 'Net asset value at the reporting date'
FROM FUND_NAV_QUARTERLY n JOIN CONFIG c ON n.quarter_end = c.nav_date;

CREATE OR REPLACE VIEW FUND_METRICS AS
WITH called AS (SELECT fund_id, SUM(amount_musd) AS called_musd FROM CAPITAL_CALLS GROUP BY 1),
dist AS (SELECT fund_id, SUM(amount_musd) AS distributed_musd FROM DISTRIBUTIONS GROUP BY 1),
nav AS (SELECT n.fund_id, n.nav_musd FROM FUND_NAV_QUARTERLY n JOIN CONFIG c ON n.quarter_end = c.nav_date),
irr AS (SELECT fund_id, XIRR(ARRAY_AGG(OBJECT_CONSTRUCT('d', TO_CHAR(flow_date, 'YYYY-MM-DD'), 'a', amount_musd))) AS net_irr FROM FUND_CASHFLOWS GROUP BY 1),
lps AS (SELECT fund_id, COUNT(*) AS lp_count FROM LP_COMMITMENTS GROUP BY 1)
SELECT f.fund_id, f.fund_name, f.vintage, f.strategy, f.status, f.commitment_musd, lps.lp_count,
       ROUND(c.called_musd, 1) AS called_musd, ROUND(f.commitment_musd - c.called_musd, 1) AS unfunded_musd,
       ROUND(COALESCE(d.distributed_musd, 0), 1) AS distributed_musd, ROUND(n.nav_musd, 1) AS nav_musd,
       ROUND(COALESCE(d.distributed_musd, 0) / c.called_musd, 2) AS dpi,
       ROUND((COALESCE(d.distributed_musd, 0) + n.nav_musd) / c.called_musd, 2) AS tvpi,
       ROUND(i.net_irr * 100, 1) AS net_irr_pct
FROM FUNDS f JOIN called c USING (fund_id) LEFT JOIN dist d USING (fund_id) JOIN nav n USING (fund_id) JOIN irr i USING (fund_id) JOIN lps USING (fund_id);

-- Sector exposure at cost of current holdings, as a share of fund commitments, against each fund's limit.
CREATE OR REPLACE VIEW SECTOR_EXPOSURE AS
SELECT pc.fund_id, f.fund_name, pc.sector, COUNT(*) AS holdings, SUM(pc.cost_musd) AS cost_musd, f.commitment_musd, f.sector_limit_pct,
       ROUND(SUM(pc.cost_musd) / f.commitment_musd * 100, 1) AS pct_of_commitments,
       SUM(pc.cost_musd) / f.commitment_musd * 100 > f.sector_limit_pct AS over_limit
FROM PORTFOLIO_COMPANIES pc JOIN FUNDS f ON f.fund_id = pc.fund_id
WHERE pc.status = 'Held' GROUP BY pc.fund_id, f.fund_name, pc.sector, f.commitment_musd, f.sector_limit_pct;

-- Open pipeline with the equity check each deal would need, and the fund's sector share if it closed.
CREATE OR REPLACE VIEW PIPELINE AS
SELECT d.*, ROUND(d.ev_musd * 0.45) AS equity_check_musd,
       ROUND((COALESCE(se.cost_musd, 0) + d.ev_musd * 0.45) / f.commitment_musd * 100, 1) AS sector_pct_if_closed, f.sector_limit_pct,
       m.file_name AS memo_file
FROM DEALS d JOIN FUNDS f ON f.fund_id = d.fund_id
LEFT JOIN SECTOR_EXPOSURE se ON se.fund_id = d.fund_id AND se.sector = d.sector
LEFT JOIN DOCUMENTS m ON m.deal_id = d.deal_id AND m.doc_type = 'Deal memo'
WHERE d.stage <> 'Closed';

-- 6. Cortex Search over every document ----------------------------------------
CREATE OR REPLACE CORTEX SEARCH SERVICE DOC_SEARCH
  ON chunk
  ATTRIBUTES doc_type, company_name, deal_id, fund_id, fiscal_quarter
  WAREHOUSE = PMDR_WH
  TARGET_LAG = '1 day'
  AS SELECT chunk, file_name, title, doc_type, company_name, deal_id, fund_id, fiscal_quarter, TO_CHAR(doc_date, 'YYYY-MM-DD') AS doc_date FROM DOC_CHUNKS;

-- 7. Semantic view for Cortex Analyst, and a Cortex Agent that uses both ------
CREATE OR REPLACE SEMANTIC VIEW DEAL_ROOM_SV
  TABLES (
    funds AS FUND_METRICS PRIMARY KEY (fund_id) COMMENT = 'One row per fund: commitments, called, distributed, NAV, DPI, TVPI, net IRR',
    companies AS PORTFOLIO_COMPANIES PRIMARY KEY (company_id) COMMENT = 'Portfolio companies, held and exited',
    kpis AS KPI_QUARTERLY PRIMARY KEY (company_id, fiscal_quarter) COMMENT = 'Plan versus actual revenue and EBITDA per company and quarter. Q2 and Q3 2026 actuals were extracted from company report PDFs',
    monitor AS COMPANY_MONITOR PRIMARY KEY (company_id) COMMENT = 'Latest covenant tests and plan status per held company',
    exposure AS SECTOR_EXPOSURE PRIMARY KEY (fund_id, sector) COMMENT = 'Sector exposure at cost as a share of fund commitments',
    pipeline AS PIPELINE PRIMARY KEY (deal_id) COMMENT = 'Open deals in the pipeline',
    history AS DEALS PRIMARY KEY (deal_id) COMMENT = 'Every deal, open and closed, with its outcome (realized multiple, written down, held or open)'
  )
  RELATIONSHIPS (
    companies_to_funds AS companies (fund_id) REFERENCES funds,
    kpis_to_companies AS kpis (company_id) REFERENCES companies,
    monitor_to_companies AS monitor (company_id) REFERENCES companies,
    exposure_to_funds AS exposure (fund_id) REFERENCES funds,
    pipeline_to_funds AS pipeline (fund_id) REFERENCES funds,
    history_to_funds AS history (fund_id) REFERENCES funds
  )
  FACTS (
    funds.commitment_musd AS commitment_musd COMMENT = 'Fund commitments, USD millions',
    funds.called_musd AS called_musd COMMENT = 'Capital called, USD millions',
    funds.distributed_musd AS distributed_musd COMMENT = 'Distributions paid, USD millions',
    funds.nav_musd AS nav_musd COMMENT = 'Net asset value at 2026-09-30, USD millions',
    funds.dpi AS dpi COMMENT = 'Distributions to paid-in capital',
    funds.tvpi AS tvpi COMMENT = 'Total value (distributions plus NAV) to paid-in capital',
    funds.net_irr_pct AS net_irr_pct COMMENT = 'Net IRR in percent (simplified: no carried interest)',
    companies.cost_musd AS cost_musd COMMENT = 'Invested cost, USD millions',
    companies.fair_value_musd AS fair_value_musd COMMENT = 'Fair value of held companies, USD millions',
    companies.realized_musd AS realized_musd COMMENT = 'Proceeds from exited companies, USD millions',
    companies.multiple_on_cost AS ROUND(COALESCE(realized_musd, fair_value_musd) / cost_musd, 2) COMMENT = 'Realized or fair value divided by cost (MOIC)',
    kpis.plan_ebitda_musd AS plan_ebitda_musd COMMENT = 'Budgeted EBITDA for the quarter, USD millions',
    kpis.actual_ebitda_musd AS actual_ebitda_musd COMMENT = 'Actual adjusted EBITDA for the quarter, USD millions',
    kpis.plan_revenue_musd AS plan_revenue_musd COMMENT = 'Budgeted revenue, USD millions',
    kpis.actual_revenue_musd AS actual_revenue_musd COMMENT = 'Actual revenue, USD millions',
    kpis.ebitda_vs_plan_pct AS ebitda_vs_plan_pct COMMENT = 'Actual EBITDA versus plan in percent; negative means below plan',
    monitor.net_leverage AS net_leverage COMMENT = 'Net debt divided by LTM adjusted EBITDA, latest quarter',
    monitor.max_net_leverage AS max_net_leverage COMMENT = 'Maximum total net leverage covenant from the term sheet',
    monitor.interest_coverage AS interest_coverage COMMENT = 'LTM adjusted EBITDA divided by LTM cash interest',
    monitor.min_interest_coverage AS min_interest_coverage COMMENT = 'Minimum interest coverage covenant from the term sheet',
    monitor.misses_last_2q AS misses_last_2q COMMENT = 'Number of the last two quarters with EBITDA more than 5% below plan',
    exposure.pct_of_commitments AS pct_of_commitments COMMENT = 'Sector cost as percent of fund commitments',
    exposure.sector_limit_pct AS sector_limit_pct COMMENT = 'Fund sector concentration limit, percent of commitments',
    pipeline.ev_musd AS ev_musd COMMENT = 'Enterprise value, USD millions',
    pipeline.equity_check_musd AS equity_check_musd COMMENT = 'Estimated equity check, USD millions',
    pipeline.sector_pct_if_closed AS sector_pct_if_closed COMMENT = 'Fund sector share if this deal closed, percent of commitments'
  )
  DIMENSIONS (
    funds.fund_id AS fund_id, funds.fund_name AS fund_name WITH SYNONYMS = ('fund') COMMENT = 'Growth Buyout Fund II, III or IV',
    funds.vintage AS vintage COMMENT = 'Vintage year',
    companies.company_id AS company_id, companies.company_name AS company_name WITH SYNONYMS = ('holding', 'portfolio company'),
    companies.sector AS sector COMMENT = 'Healthcare Services, Software, Industrials, Consumer, Business Services, Fintech',
    companies.company_status AS status COMMENT = 'Held or Exited',
    kpis.fiscal_quarter AS fiscal_quarter COMMENT = 'Quarter like 2026Q3. The latest reported quarter is 2026Q3',
    kpis.actual_source AS actual_source COMMENT = 'Where the actual came from: portfolio system or company report (AI_EXTRACT)',
    kpis.source_file AS source_file COMMENT = 'Company report PDF the actual was extracted from',
    kpis.missed_ebitda_plan AS missed_ebitda_plan COMMENT = 'True when actual EBITDA is more than 5% below plan',
    monitor.covenant_status AS covenant_status COMMENT = 'BREACH, WATCH (within 10% of the limit) or OK',
    monitor.plan_status AS plan_status COMMENT = 'MISSED TWICE, MISSED ONCE or ON PLAN over the last two quarters',
    monitor.term_sheet_file AS term_sheet_file COMMENT = 'Term sheet PDF the covenant was extracted from',
    monitor.report_file AS report_file COMMENT = 'Latest company report PDF used for the covenant test',
    exposure.over_limit AS over_limit COMMENT = 'True when the sector is above the fund limit',
    exposure.exposure_sector AS sector,
    pipeline.deal_id AS deal_id, pipeline.project_name AS project_name, pipeline.target_name AS target_name,
    pipeline.stage AS stage COMMENT = 'Sourced, Screening, Diligence, IC review, Signed',
    pipeline.pipeline_sector AS sector,
    history.history_deal_id AS deal_id, history.history_project AS project_name WITH SYNONYMS = ('past deal', 'prior deal'),
    history.history_target AS target_name, history.history_sector AS sector, history.history_stage AS stage,
    history.outcome AS outcome COMMENT = 'Realized multiple for exits, Written down for losses, Held, or Open for the pipeline',
    history.history_company_id AS company_id
  )
  METRICS (
    funds.total_commitments AS SUM(funds.commitment_musd) COMMENT = 'Total commitments, USD millions',
    funds.total_nav AS SUM(funds.nav_musd) COMMENT = 'Total NAV, USD millions',
    companies.holding_count AS COUNT(companies.company_id) COMMENT = 'Number of companies',
    pipeline.deal_count AS COUNT(pipeline.deal_id) COMMENT = 'Number of open deals',
    pipeline.pipeline_ev AS SUM(pipeline.ev_musd) COMMENT = 'Pipeline enterprise value, USD millions'
  )
  COMMENT = 'Private markets funds, holdings, KPIs, covenants and pipeline (synthetic)';

CREATE OR REPLACE AGENT DEAL_ROOM_AGENT
  COMMENT = 'Answers questions across fund data and deal documents (synthetic data)'
  FROM SPECIFICATION
  $$
  models:
    orchestration: auto
  instructions:
    response: "You help a private equity investment team. Figures are USD millions. The latest reported quarter is 2026Q3 and NAV is as of 2026-09-30. Answer briefly. Name the companies, quarters and figures. For how a past deal turned out, read the outcome column of the deal history. Cite the source PDF file name for any fact that came from a document or from a column like source_file, report_file or term_sheet_file. Say the data is synthetic. Do not name any real company."
    orchestration: "Use the fund_data tool for funds, holdings, plan versus actual KPIs, covenant status, sector exposure and the pipeline. Use the documents tool for anything written in deal memos, term sheets or company reports, such as commentary, risks, covenant wording or why a company missed plan. Use both when a question asks what happened and why."
  tools:
    - tool_spec:
        type: "cortex_analyst_text_to_sql"
        name: "fund_data"
        description: "Fund metrics, portfolio companies, quarterly plan versus actual revenue and EBITDA, covenant tests, sector exposure, deal pipeline"
    - tool_spec:
        type: "cortex_search"
        name: "documents"
        description: "Full text of deal memos, credit term sheets and quarterly company reports"
  tool_resources:
    fund_data:
      semantic_view: "PRIVATE_MARKETS_DEMO.DEALS.DEAL_ROOM_SV"
      execution_environment:
        type: "warehouse"
        warehouse: "PMDR_WH"
    documents:
      name: "PRIVATE_MARKETS_DEMO.DEALS.DOC_SEARCH"
      max_results: 5
      id_column: "file_name"
      title_column: "title"
  $$;

-- 8. App tables: documents uploaded through the app --------------------------
CREATE STAGE IF NOT EXISTS APP.UPLOADS DIRECTORY = (ENABLE = TRUE) ENCRYPTION = (TYPE = 'SNOWFLAKE_SSE') COMMENT = 'PDFs uploaded from the Document intake screen';
CREATE OR REPLACE TABLE APP.UPLOAD_EXTRACTS (
  upload_id STRING DEFAULT UUID_STRING(), file_name STRING, doc_type STRING, result VARIANT, parsed_chars NUMBER, chunks NUMBER, latency_ms NUMBER,
  uploaded_by STRING DEFAULT CURRENT_USER(), uploaded_at TIMESTAMP_NTZ DEFAULT SYSDATE());  -- UTC

-- 9. Quick checks ---------------------------------------------------------------
SELECT * FROM EXTRACTION_ACCURACY;
SELECT company_name, fund_id, covenant_status, plan_status, net_leverage, max_net_leverage, last_q_ebitda_vs_plan_pct, prior_q_ebitda_vs_plan_pct
FROM COMPANY_MONITOR ORDER BY severity_rank, company_name;
SELECT fund_name, called_musd, distributed_musd, nav_musd, dpi, tvpi, net_irr_pct FROM FUND_METRICS ORDER BY fund_id;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
