-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"cfo-intelligence","version":"2026-12","event":"setup","script":"sql/setup.sql"}';
-- [/snow-packs:tracking]
-- ============================================================================
-- CFO Intelligence: Snowflake setup
-- Synthetic data and illustrative logic only. Not a close or consolidation
-- system of record, and not accounting, audit or regulatory advice.
-- ============================================================================
-- Run top to bottom in a Snowsight SQL worksheet. No edits or find-and-replace.
--
-- Requires: ACCOUNTADMIN (to create the two roles and a read-only Git API
-- integration) and SYSADMIN. Enterprise Edition (row access policies).
-- Cortex AI (AI_COMPLETE, Cortex Analyst, Cortex Agents) in your region or
-- with cross-region inference enabled.
--
-- Creates (sql/cleanup.sql drops all of it); changes nothing that already exists:
--   roles        CFO_INTEL_ROLE        least-privilege pipeline + app role (group CFO view)
--                CFO_INTEL_UK_ROLE     persona: UK entity controller, sees one entity
--   warehouse    CFO_INTEL_WH          XSMALL, AUTO_SUSPEND = 60
--   integration  CFO_INTEL_GIT_API     read-only access to the public example repository
--   database     CFO_INTEL             schemas RAW, FIN, APP
--   RAW  Git repository CFO_REPO, stage SEED, tables ENTITIES, CHART_OF_ACCOUNTS,
--        COST_CENTERS, FX_RATES, GL_BALANCES, BUDGET, FORECAST, INTERCOMPANY,
--        HEADCOUNT, NII_DRIVERS, CONFIG
--   FIN  dynamic tables GL_TRANSLATED, BUDGET_TRANSLATED, IC_RECON, ELIMINATIONS,
--        CONSOLIDATED, BVA; table FORECAST_DRIVER; Snowpark procedure RUN_DRIVER_FORECAST
--   APP  table ENTITY_ACCESS, row access policy ENTITY_RAP, views PL_LINES, BS_LINES,
--        IC_MATCHES, NII_RATE_VOLUME, HEADCOUNT_V, OUTLOOK, semantic view FINANCE_SV,
--        agent FINANCE_AGENT
-- ============================================================================

-- --------------------------------------------------------------------------
-- 0. Account level: two roles and a read-only Git integration
-- --------------------------------------------------------------------------
USE ROLE ACCOUNTADMIN;
CREATE ROLE IF NOT EXISTS CFO_INTEL_ROLE
  COMMENT = 'CFO Intelligence example: owns only objects in CFO_INTEL';
CREATE ROLE IF NOT EXISTS CFO_INTEL_UK_ROLE
  COMMENT = 'CFO Intelligence example persona: UK entity controller (read-only, one entity)';
GRANT ROLE CFO_INTEL_ROLE TO ROLE SYSADMIN;
SET my_user = CURRENT_USER();
GRANT ROLE CFO_INTEL_ROLE TO USER IDENTIFIER($my_user);
GRANT ROLE CFO_INTEL_UK_ROLE TO USER IDENTIFIER($my_user);
GRANT DATABASE ROLE SNOWFLAKE.CORTEX_USER TO ROLE CFO_INTEL_ROLE;    -- AI_COMPLETE, Cortex Analyst, Cortex Agents
GRANT DATABASE ROLE SNOWFLAKE.CORTEX_USER TO ROLE CFO_INTEL_UK_ROLE; -- the persona asks the agent too

CREATE API INTEGRATION IF NOT EXISTS CFO_INTEL_GIT_API
  API_PROVIDER = git_https_api
  API_ALLOWED_PREFIXES = ('https://github.com/sfc-gh-ooral/')
  ENABLED = TRUE
  COMMENT = 'CFO Intelligence example: read-only access to the public repository';
GRANT USAGE ON INTEGRATION CFO_INTEL_GIT_API TO ROLE CFO_INTEL_ROLE;

-- --------------------------------------------------------------------------
-- 1. Warehouse, database, schemas (SYSADMIN), with schema-scoped grants only
-- --------------------------------------------------------------------------
USE ROLE SYSADMIN;
CREATE WAREHOUSE IF NOT EXISTS CFO_INTEL_WH
  WAREHOUSE_SIZE = XSMALL AUTO_SUSPEND = 60 AUTO_RESUME = TRUE INITIALLY_SUSPENDED = TRUE
  COMMENT = 'CFO Intelligence example [snow-packs:cfo-intelligence@2026-12]';
CREATE DATABASE IF NOT EXISTS CFO_INTEL COMMENT = 'CFO Intelligence example (synthetic data) [snow-packs:cfo-intelligence@2026-12]';
CREATE SCHEMA IF NOT EXISTS CFO_INTEL.RAW
  COMMENT = 'Snow Packs: CFO Intelligence (schema) [snow-packs:cfo-intelligence@2026-12]';
CREATE SCHEMA IF NOT EXISTS CFO_INTEL.FIN
  COMMENT = 'Snow Packs: CFO Intelligence (schema) [snow-packs:cfo-intelligence@2026-12]';
CREATE SCHEMA IF NOT EXISTS CFO_INTEL.APP
  COMMENT = 'Snow Packs: CFO Intelligence (schema) [snow-packs:cfo-intelligence@2026-12]';

GRANT USAGE, OPERATE ON WAREHOUSE CFO_INTEL_WH TO ROLE CFO_INTEL_ROLE;
GRANT USAGE ON WAREHOUSE CFO_INTEL_WH TO ROLE CFO_INTEL_UK_ROLE;
GRANT USAGE ON DATABASE CFO_INTEL TO ROLE CFO_INTEL_ROLE;
GRANT USAGE ON DATABASE CFO_INTEL TO ROLE CFO_INTEL_UK_ROLE;          -- persona: read-only, APP schema only
GRANT USAGE ON SCHEMA CFO_INTEL.APP TO ROLE CFO_INTEL_UK_ROLE;
GRANT USAGE, CREATE TABLE, CREATE STAGE, CREATE FILE FORMAT, CREATE GIT REPOSITORY ON SCHEMA CFO_INTEL.RAW TO ROLE CFO_INTEL_ROLE;
GRANT USAGE, CREATE TABLE, CREATE DYNAMIC TABLE, CREATE PROCEDURE ON SCHEMA CFO_INTEL.FIN TO ROLE CFO_INTEL_ROLE;
GRANT USAGE, CREATE TABLE, CREATE VIEW, CREATE ROW ACCESS POLICY, CREATE SEMANTIC VIEW, CREATE AGENT
  ON SCHEMA CFO_INTEL.APP TO ROLE CFO_INTEL_ROLE;

-- Everything below runs as the least-privilege role.
USE ROLE CFO_INTEL_ROLE;
USE WAREHOUSE CFO_INTEL_WH;
USE SCHEMA CFO_INTEL.RAW;

-- --------------------------------------------------------------------------
-- 2. Synthetic data from the public repository (scripts/generate_data.py,
--    fixed seed). Fiscal year 2026; October 2026 is the latest closed month.
-- --------------------------------------------------------------------------
CREATE OR REPLACE GIT REPOSITORY CFO_REPO
  API_INTEGRATION = CFO_INTEL_GIT_API
  ORIGIN = 'https://github.com/sfc-gh-ooral/snow-packs.git';
ALTER GIT REPOSITORY CFO_REPO FETCH;
CREATE OR REPLACE STAGE SEED COMMENT = 'Synthetic CSVs copied from the repository';
COPY FILES INTO @SEED FROM @CFO_REPO/branches/main/data/csv/;
CREATE OR REPLACE FILE FORMAT CSV_FMT TYPE = CSV PARSE_HEADER = TRUE FIELD_OPTIONALLY_ENCLOSED_BY = '"' EMPTY_FIELD_AS_NULL = TRUE;

CREATE OR REPLACE TABLE CONFIG (GROUP_NAME STRING, FISCAL_YEAR NUMBER, LAST_CLOSED_MONTH DATE, REPORTING_CURRENCY STRING) AS
SELECT 'Marrowind Financial Group', 2026, '2026-10-01'::DATE, 'USD';

CREATE OR REPLACE TABLE ENTITIES (ENTITY_ID STRING, ENTITY_NAME STRING, CURRENCY STRING, COUNTRY STRING, PARENT_ENTITY_ID STRING);
CREATE OR REPLACE TABLE CHART_OF_ACCOUNTS (ACCOUNT STRING, ACCOUNT_NAME STRING, ACCOUNT_TYPE STRING, REPORT_LINE STRING, SORT_ORDER NUMBER);
CREATE OR REPLACE TABLE COST_CENTERS (COST_CENTER_ID STRING, ENTITY_ID STRING, COST_CENTER_NAME STRING, SEGMENT STRING, VENDOR STRING);
CREATE OR REPLACE TABLE FX_RATES (MONTH DATE, CURRENCY STRING, AVG_RATE NUMBER(10,4), END_RATE NUMBER(10,4), BUDGET_RATE NUMBER(10,4));
CREATE OR REPLACE TABLE GL_BALANCES (MONTH DATE, ENTITY_ID STRING, COST_CENTER_ID STRING, ACCOUNT STRING, AMOUNT_LC NUMBER(18,2));
CREATE OR REPLACE TABLE BUDGET (MONTH DATE, ENTITY_ID STRING, COST_CENTER_ID STRING, ACCOUNT STRING, AMOUNT_LC NUMBER(18,2));
CREATE OR REPLACE TABLE FORECAST (MONTH DATE, ENTITY_ID STRING, COST_CENTER_ID STRING, ACCOUNT STRING, AMOUNT_LC NUMBER(18,2), VERSION STRING);
CREATE OR REPLACE TABLE INTERCOMPANY (MONTH DATE, SELLER_ENTITY_ID STRING, BUYER_ENTITY_ID STRING, SELLER_ACCOUNT STRING, BUYER_ACCOUNT STRING,
  SELLER_AMOUNT NUMBER(18,2), BUYER_AMOUNT NUMBER(18,2), CURRENCY STRING, DOCUMENT_ID STRING, NOTE STRING);
CREATE OR REPLACE TABLE HEADCOUNT (MONTH DATE, ENTITY_ID STRING, COST_CENTER_ID STRING, FTE_ACTUAL NUMBER(8,0), FTE_BUDGET NUMBER(8,0));
CREATE OR REPLACE TABLE NII_DRIVERS (MONTH DATE, ENTITY_ID STRING, PRODUCT STRING, COST_CENTER_ID STRING, ACCOUNT STRING,
  AVG_BALANCE_M NUMBER(14,1), RATE NUMBER(10,5), BUDGET_BALANCE_M NUMBER(14,1), BUDGET_RATE NUMBER(10,5));

COPY INTO ENTITIES FROM @SEED/entities.csv FILE_FORMAT = CSV_FMT MATCH_BY_COLUMN_NAME = CASE_INSENSITIVE;
COPY INTO CHART_OF_ACCOUNTS FROM @SEED/chart_of_accounts.csv FILE_FORMAT = CSV_FMT MATCH_BY_COLUMN_NAME = CASE_INSENSITIVE;
COPY INTO COST_CENTERS FROM @SEED/cost_centers.csv FILE_FORMAT = CSV_FMT MATCH_BY_COLUMN_NAME = CASE_INSENSITIVE;
COPY INTO FX_RATES FROM @SEED/fx_rates.csv FILE_FORMAT = CSV_FMT MATCH_BY_COLUMN_NAME = CASE_INSENSITIVE;
COPY INTO GL_BALANCES FROM @SEED/gl_balances.csv FILE_FORMAT = CSV_FMT MATCH_BY_COLUMN_NAME = CASE_INSENSITIVE;
COPY INTO BUDGET FROM @SEED/budget.csv FILE_FORMAT = CSV_FMT MATCH_BY_COLUMN_NAME = CASE_INSENSITIVE;
COPY INTO FORECAST FROM @SEED/forecast.csv FILE_FORMAT = CSV_FMT MATCH_BY_COLUMN_NAME = CASE_INSENSITIVE;
COPY INTO INTERCOMPANY FROM @SEED/intercompany.csv FILE_FORMAT = CSV_FMT MATCH_BY_COLUMN_NAME = CASE_INSENSITIVE;
COPY INTO HEADCOUNT FROM @SEED/headcount.csv FILE_FORMAT = CSV_FMT MATCH_BY_COLUMN_NAME = CASE_INSENSITIVE;
COPY INTO NII_DRIVERS FROM @SEED/nii_drivers.csv FILE_FORMAT = CSV_FMT MATCH_BY_COLUMN_NAME = CASE_INSENSITIVE;

-- --------------------------------------------------------------------------
-- 3. Consolidation as Dynamic Tables: FX translation, intercompany matching,
--    eliminations, the consolidated ledger and budget versus actual.
--    P&L lines translate at the monthly average rate, balance sheet lines at
--    the month-end rate, budget at the fixed budget rate. AMOUNT_USD_CC is
--    actual at the budget rate (constant currency).
-- --------------------------------------------------------------------------
USE SCHEMA CFO_INTEL.FIN;

CREATE OR REPLACE DYNAMIC TABLE GL_TRANSLATED
  TARGET_LAG = 'DOWNSTREAM' WAREHOUSE = CFO_INTEL_WH REFRESH_MODE = AUTO
  COMMENT = 'Actuals translated to USD: average rate for P&L, month-end rate for balance sheet'
AS
SELECT g.MONTH, g.ENTITY_ID, g.COST_CENTER_ID, g.ACCOUNT, a.ACCOUNT_TYPE, e.CURRENCY, g.AMOUNT_LC,
       IFF(a.ACCOUNT_TYPE IN ('ASSET', 'LIABILITY', 'EQUITY'), f.END_RATE, f.AVG_RATE) AS RATE,
       ROUND(g.AMOUNT_LC * IFF(a.ACCOUNT_TYPE IN ('ASSET', 'LIABILITY', 'EQUITY'), f.END_RATE, f.AVG_RATE), 2) AS AMOUNT_USD,
       ROUND(g.AMOUNT_LC * f.BUDGET_RATE, 2) AS AMOUNT_USD_CC
FROM CFO_INTEL.RAW.GL_BALANCES g
JOIN CFO_INTEL.RAW.ENTITIES e ON e.ENTITY_ID = g.ENTITY_ID
JOIN CFO_INTEL.RAW.CHART_OF_ACCOUNTS a ON a.ACCOUNT = g.ACCOUNT
JOIN CFO_INTEL.RAW.FX_RATES f ON f.MONTH = g.MONTH AND f.CURRENCY = e.CURRENCY;

CREATE OR REPLACE DYNAMIC TABLE BUDGET_TRANSLATED
  TARGET_LAG = 'DOWNSTREAM' WAREHOUSE = CFO_INTEL_WH REFRESH_MODE = AUTO
  COMMENT = 'Budget translated to USD at the budget rate'
AS
SELECT b.MONTH, b.ENTITY_ID, b.COST_CENTER_ID, b.ACCOUNT, ROUND(b.AMOUNT_LC * f.BUDGET_RATE, 2) AS BUDGET_USD
FROM CFO_INTEL.RAW.BUDGET b
JOIN CFO_INTEL.RAW.ENTITIES e ON e.ENTITY_ID = b.ENTITY_ID
JOIN CFO_INTEL.RAW.FX_RATES f ON f.MONTH = b.MONTH AND f.CURRENCY = e.CURRENCY;

-- Both sides of each intercompany billing, in the billing currency (USD).
CREATE OR REPLACE DYNAMIC TABLE IC_RECON
  TARGET_LAG = 'DOWNSTREAM' WAREHOUSE = CFO_INTEL_WH REFRESH_MODE = AUTO
  COMMENT = 'Intercompany matching: seller and buyer amounts, matched amount and difference'
AS
SELECT MONTH, SELLER_ENTITY_ID, BUYER_ENTITY_ID, SELLER_ACCOUNT, BUYER_ACCOUNT, DOCUMENT_ID, NOTE,
       SELLER_AMOUNT, BUYER_AMOUNT, LEAST(SELLER_AMOUNT, BUYER_AMOUNT) AS MATCHED_AMOUNT,
       SELLER_AMOUNT - BUYER_AMOUNT AS DIFFERENCE,
       IFF(ABS(SELLER_AMOUNT - BUYER_AMOUNT) <= 1000, 'Matched', 'Unreconciled') AS STATUS
FROM CFO_INTEL.RAW.INTERCOMPANY;

-- Eliminations post only the matched amount; an unreconciled difference stays in
-- the consolidated numbers until someone fixes the booking. Budget eliminates
-- the planned billing in full.
CREATE OR REPLACE DYNAMIC TABLE ELIMINATIONS
  TARGET_LAG = 'DOWNSTREAM' WAREHOUSE = CFO_INTEL_WH REFRESH_MODE = AUTO
  COMMENT = 'Elimination entries (entity ELIM): intercompany revenue, charges, receivables and payables'
AS
SELECT MONTH, 'ACTUAL' AS SCENARIO, SELLER_ACCOUNT AS ACCOUNT, -SUM(MATCHED_AMOUNT) AS AMOUNT_USD FROM IC_RECON GROUP BY MONTH, SELLER_ACCOUNT
UNION ALL
SELECT MONTH, 'ACTUAL', BUYER_ACCOUNT, -SUM(MATCHED_AMOUNT) FROM IC_RECON GROUP BY MONTH, BUYER_ACCOUNT
UNION ALL
SELECT MONTH, 'ACTUAL', ACCOUNT, -AMOUNT_USD FROM (
  SELECT r.MONTH, a.ACCOUNT, LEAST(r.REC, r.PAY) AS AMOUNT_USD
  FROM (SELECT MONTH, SUM(IFF(ACCOUNT = '1400', AMOUNT_USD, 0)) AS REC, SUM(IFF(ACCOUNT = '2300', AMOUNT_USD, 0)) AS PAY
        FROM GL_TRANSLATED WHERE ACCOUNT IN ('1400', '2300') GROUP BY MONTH) r
  CROSS JOIN (SELECT '1400' AS ACCOUNT UNION ALL SELECT '2300') a)
UNION ALL
SELECT MONTH, 'BUDGET', ACCOUNT, -SUM(BUDGET_USD) FROM BUDGET_TRANSLATED WHERE ACCOUNT IN ('4120', '6500') GROUP BY MONTH, ACCOUNT;

CREATE OR REPLACE DYNAMIC TABLE CONSOLIDATED
  TARGET_LAG = 'DOWNSTREAM' WAREHOUSE = CFO_INTEL_WH REFRESH_MODE = AUTO
  COMMENT = 'Consolidated actuals in USD: translated entity ledgers plus eliminations'
AS
SELECT MONTH, ENTITY_ID, COST_CENTER_ID, ACCOUNT, AMOUNT_USD, AMOUNT_USD_CC FROM GL_TRANSLATED
UNION ALL
SELECT MONTH, 'ELIM', 'ELIM', ACCOUNT, AMOUNT_USD, AMOUNT_USD FROM ELIMINATIONS WHERE SCENARIO = 'ACTUAL';

-- Budget versus actual by month, entity, cost center and P&L account.
-- SIGN is +1 for revenue and -1 for expense, so SIGN * amount sums to profit and
-- SIGN * (actual - budget) is the favorable (+) or unfavorable (-) variance.
CREATE OR REPLACE DYNAMIC TABLE BVA
  TARGET_LAG = '12 hours' WAREHOUSE = CFO_INTEL_WH REFRESH_MODE = AUTO
  COMMENT = 'Budget versus actual (P&L), USD, with constant-currency actuals'
AS
SELECT x.MONTH, x.ENTITY_ID, x.COST_CENTER_ID, x.ACCOUNT, IFF(a.ACCOUNT_TYPE = 'REVENUE', 1, -1) AS SIGN,
       SUM(x.ACTUAL_USD) AS ACTUAL_USD, SUM(x.ACTUAL_USD_CC) AS ACTUAL_USD_CC, SUM(x.BUDGET_USD) AS BUDGET_USD
FROM (
  SELECT MONTH, ENTITY_ID, COST_CENTER_ID, ACCOUNT, AMOUNT_USD AS ACTUAL_USD, AMOUNT_USD_CC AS ACTUAL_USD_CC, 0 AS BUDGET_USD FROM CONSOLIDATED
  UNION ALL
  SELECT MONTH, ENTITY_ID, COST_CENTER_ID, ACCOUNT, 0, 0, BUDGET_USD FROM BUDGET_TRANSLATED
  UNION ALL
  SELECT MONTH, 'ELIM', 'ELIM', ACCOUNT, 0, 0, AMOUNT_USD FROM ELIMINATIONS WHERE SCENARIO = 'BUDGET'
) x
JOIN CFO_INTEL.RAW.CHART_OF_ACCOUNTS a ON a.ACCOUNT = x.ACCOUNT AND a.ACCOUNT_TYPE IN ('REVENUE', 'EXPENSE')
GROUP BY x.MONTH, x.ENTITY_ID, x.COST_CENTER_ID, x.ACCOUNT, a.ACCOUNT_TYPE;

-- --------------------------------------------------------------------------
-- 4. Driver-based forecast in Snowpark Python for the open months (Nov, Dec).
--    Interest lines: last three months' balance growth and the latest rate.
--    Every other P&L line: the average of the last three closed months.
-- --------------------------------------------------------------------------
CREATE OR REPLACE TABLE FORECAST_DRIVER (MONTH DATE, ENTITY_ID STRING, COST_CENTER_ID STRING, ACCOUNT STRING, AMOUNT_LC NUMBER(18,2),
  METHOD STRING, RUN_AT TIMESTAMP_NTZ);

CREATE OR REPLACE PROCEDURE RUN_DRIVER_FORECAST()
  RETURNS STRING
  LANGUAGE PYTHON
  RUNTIME_VERSION = '3.11'
  PACKAGES = ('snowflake-snowpark-python')
  HANDLER = 'run'
  COMMENT = 'Driver-based forecast for the months after the last close'
  EXECUTE AS OWNER
AS
$$
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from snowflake.snowpark.functions import sysdate

def add_months(d, n):
    m = d.month - 1 + n
    return date(d.year + m // 12, m % 12 + 1, 1)

def run(session):
    last = session.sql("SELECT LAST_CLOSED_MONTH FROM CFO_INTEL.RAW.CONFIG").collect()[0][0]
    window = [add_months(last, -k) for k in (2, 1, 0)]
    future = [add_months(last, k) for k in (1, 2) if add_months(last, k).year == last.year]
    w = ",".join(f"'{d.isoformat()}'" for d in window)
    rows = []
    # Interest lines from the NII drivers.
    drv = session.sql(f"""SELECT ENTITY_ID, PRODUCT, COST_CENTER_ID, ACCOUNT, MONTH, AVG_BALANCE_M, RATE
                         FROM CFO_INTEL.RAW.NII_DRIVERS WHERE MONTH IN ({w})
                         ORDER BY ENTITY_ID, PRODUCT, MONTH""").collect()
    by = {}
    for r in drv:
        by.setdefault((r["ENTITY_ID"], r["PRODUCT"], r["COST_CENTER_ID"], r["ACCOUNT"]), []).append(r)
    for (e, p, cc, acct), rs in sorted(by.items()):
        b0, b2 = float(rs[0]["AVG_BALANCE_M"]), float(rs[-1]["AVG_BALANCE_M"])
        growth = (b2 / b0) ** 0.5 - 1 if b0 else 0.0
        rate = float(rs[-1]["RATE"])
        for k, m in enumerate(future, start=1):
            bal = b2 * (1 + growth) ** k
            amt = Decimal(repr(bal * rate / 12 * 1_000_000)).quantize(Decimal("0.01"), ROUND_HALF_UP)
            rows.append((m, e, cc, acct, amt, f"Balance trend {growth*100:+.2f}%/mo at latest rate {rate*100:.2f}%"))
    # Fees and expenses: three-month run rate.
    rr = session.sql(f"""SELECT g.ENTITY_ID, g.COST_CENTER_ID, g.ACCOUNT, SUM(g.AMOUNT_LC) / 3 AS RUN_RATE
                        FROM CFO_INTEL.RAW.GL_BALANCES g
                        JOIN CFO_INTEL.RAW.CHART_OF_ACCOUNTS a ON a.ACCOUNT = g.ACCOUNT
                        WHERE g.MONTH IN ({w}) AND a.ACCOUNT_TYPE IN ('REVENUE','EXPENSE')
                          AND g.ACCOUNT NOT IN ('4000','4010','5000','5010')
                        GROUP BY 1, 2, 3 ORDER BY 1, 2, 3""").collect()
    for r in rr:
        amt = Decimal(str(r["RUN_RATE"])).quantize(Decimal("0.01"), ROUND_HALF_UP)
        for m in future:
            rows.append((m, r["ENTITY_ID"], r["COST_CENTER_ID"], r["ACCOUNT"], amt, "Three-month run rate"))
    session.sql("DELETE FROM CFO_INTEL.FIN.FORECAST_DRIVER").collect()
    if rows:
        df = session.create_dataframe(rows, schema=["MONTH", "ENTITY_ID", "COST_CENTER_ID", "ACCOUNT", "AMOUNT_LC", "METHOD"])
        df = df.with_column("RUN_AT", sysdate())
        df.write.mode("append").save_as_table("CFO_INTEL.FIN.FORECAST_DRIVER", column_order="name")
    months = ", ".join(m.strftime("%b %Y") for m in future)
    return f"{len(rows)} forecast lines for {months} from data closed through {last.strftime('%b %Y')}"
$$;
CALL RUN_DRIVER_FORECAST();

-- --------------------------------------------------------------------------
-- 5. App views, all behind one row access policy by entity. The example role
--    (group CFO) sees every entity and the eliminations; CFO_INTEL_UK_ROLE sees
--    only Marrowind Bank UK plc. Add rows to ENTITY_ACCESS for other roles.
-- --------------------------------------------------------------------------
USE SCHEMA CFO_INTEL.APP;

CREATE OR REPLACE TABLE ENTITY_ACCESS (ROLE_NAME STRING, ENTITY_ID STRING) AS
SELECT * FROM VALUES ('CFO_INTEL_UK_ROLE', 'MFG-UK');

CREATE ROW ACCESS POLICY IF NOT EXISTS ENTITY_RAP AS (ENTITY_ID STRING) RETURNS BOOLEAN ->
  CURRENT_ROLE() = 'CFO_INTEL_ROLE'
  OR EXISTS (SELECT 1 FROM CFO_INTEL.APP.ENTITY_ACCESS m WHERE m.ROLE_NAME = CURRENT_ROLE() AND m.ENTITY_ID = ENTITY_ID);

-- The views are re-created on every run, which drops any attached policy; the
-- ALTER statements after each view re-attach it.
CREATE OR REPLACE VIEW PL_LINES COMMENT = 'Consolidated P&L lines: actual, constant-currency actual and budget in USD' AS
SELECT v.MONTH, 'Q' || QUARTER(v.MONTH) || ' ' || YEAR(v.MONTH) AS QUARTER, v.ENTITY_ID,
       COALESCE(e.ENTITY_NAME, 'Eliminations') AS ENTITY_NAME, COALESCE(e.CURRENCY, 'USD') AS CURRENCY, v.COST_CENTER_ID,
       COALESCE(c.COST_CENTER_NAME, 'Intercompany eliminations') AS COST_CENTER_NAME, c.VENDOR,
       v.ACCOUNT, a.ACCOUNT_NAME, a.REPORT_LINE, a.SORT_ORDER, v.SIGN,
       v.ACTUAL_USD, v.ACTUAL_USD_CC, v.BUDGET_USD,
       v.SIGN * v.ACTUAL_USD AS ACTUAL_SIGNED_USD, v.SIGN * v.BUDGET_USD AS BUDGET_SIGNED_USD,
       v.SIGN * (v.ACTUAL_USD - v.BUDGET_USD) AS VARIANCE_USD,
       v.SIGN * (v.ACTUAL_USD_CC - v.BUDGET_USD) AS VARIANCE_CC_USD,
       v.SIGN * (v.ACTUAL_USD - v.ACTUAL_USD_CC) AS FX_EFFECT_USD
FROM CFO_INTEL.FIN.BVA v
JOIN CFO_INTEL.RAW.CHART_OF_ACCOUNTS a ON a.ACCOUNT = v.ACCOUNT
LEFT JOIN CFO_INTEL.RAW.ENTITIES e ON e.ENTITY_ID = v.ENTITY_ID
LEFT JOIN CFO_INTEL.RAW.COST_CENTERS c ON c.COST_CENTER_ID = v.COST_CENTER_ID
WHERE v.MONTH <= (SELECT LAST_CLOSED_MONTH FROM CFO_INTEL.RAW.CONFIG);
ALTER VIEW PL_LINES ADD ROW ACCESS POLICY ENTITY_RAP ON (ENTITY_ID);

CREATE OR REPLACE VIEW BS_LINES COMMENT = 'Consolidated balance sheet lines at month-end rates, USD' AS
SELECT c.MONTH, c.ENTITY_ID, COALESCE(e.ENTITY_NAME, 'Eliminations') AS ENTITY_NAME, c.ACCOUNT, a.ACCOUNT_NAME,
       a.ACCOUNT_TYPE, a.REPORT_LINE, a.SORT_ORDER, c.AMOUNT_USD
FROM CFO_INTEL.FIN.CONSOLIDATED c
JOIN CFO_INTEL.RAW.CHART_OF_ACCOUNTS a ON a.ACCOUNT = c.ACCOUNT AND a.ACCOUNT_TYPE IN ('ASSET', 'LIABILITY', 'EQUITY')
LEFT JOIN CFO_INTEL.RAW.ENTITIES e ON e.ENTITY_ID = c.ENTITY_ID;
ALTER VIEW BS_LINES ADD ROW ACCESS POLICY ENTITY_RAP ON (ENTITY_ID);

CREATE OR REPLACE VIEW IC_MATCHES COMMENT = 'Intercompany billings with both sides and the unreconciled difference (USD)' AS
SELECT r.MONTH, r.SELLER_ENTITY_ID, s.ENTITY_NAME AS SELLER_NAME, r.BUYER_ENTITY_ID AS ENTITY_ID, b.ENTITY_NAME AS BUYER_NAME,
       r.DOCUMENT_ID, r.NOTE, r.SELLER_AMOUNT, r.BUYER_AMOUNT, r.MATCHED_AMOUNT, r.DIFFERENCE, r.STATUS
FROM CFO_INTEL.FIN.IC_RECON r
JOIN CFO_INTEL.RAW.ENTITIES s ON s.ENTITY_ID = r.SELLER_ENTITY_ID
JOIN CFO_INTEL.RAW.ENTITIES b ON b.ENTITY_ID = r.BUYER_ENTITY_ID;
ALTER VIEW IC_MATCHES ADD ROW ACCESS POLICY ENTITY_RAP ON (ENTITY_ID);

-- Rate/volume split of each interest line, translated at the budget rate.
-- Volume effect = (actual balance - budget balance) x budget rate / 12.
-- Rate effect   = (actual rate - budget rate) x actual balance / 12.
-- Deposits and borrowings are expenses, so a lower rate is favorable.
CREATE OR REPLACE VIEW NII_RATE_VOLUME COMMENT = 'NII variance split into volume and rate effects, USD at budget rate' AS
SELECT d.MONTH, 'Q' || QUARTER(d.MONTH) || ' ' || YEAR(d.MONTH) AS QUARTER, d.ENTITY_ID, e.ENTITY_NAME, d.PRODUCT, d.ACCOUNT,
       IFF(d.ACCOUNT IN ('4000', '4010'), 1, -1) AS SIGN,
       d.AVG_BALANCE_M, d.BUDGET_BALANCE_M, d.RATE, d.BUDGET_RATE,
       ROUND(IFF(d.ACCOUNT IN ('4000', '4010'), 1, -1) * (d.AVG_BALANCE_M - d.BUDGET_BALANCE_M) * d.BUDGET_RATE / 12 * 1e6 * f.BUDGET_RATE, 2) AS VOLUME_EFFECT_USD,
       ROUND(IFF(d.ACCOUNT IN ('4000', '4010'), 1, -1) * (d.RATE - d.BUDGET_RATE) * d.AVG_BALANCE_M / 12 * 1e6 * f.BUDGET_RATE, 2) AS RATE_EFFECT_USD
FROM CFO_INTEL.RAW.NII_DRIVERS d
JOIN CFO_INTEL.RAW.ENTITIES e ON e.ENTITY_ID = d.ENTITY_ID
JOIN CFO_INTEL.RAW.FX_RATES f ON f.MONTH = d.MONTH AND f.CURRENCY = e.CURRENCY;
ALTER VIEW NII_RATE_VOLUME ADD ROW ACCESS POLICY ENTITY_RAP ON (ENTITY_ID);

CREATE OR REPLACE VIEW HEADCOUNT_V COMMENT = 'Full-time equivalents by cost center, actual and budget' AS
SELECT h.MONTH, h.ENTITY_ID, h.COST_CENTER_ID, c.COST_CENTER_NAME, h.FTE_ACTUAL, h.FTE_BUDGET
FROM CFO_INTEL.RAW.HEADCOUNT h JOIN CFO_INTEL.RAW.COST_CENTERS c ON c.COST_CENTER_ID = h.COST_CENTER_ID
WHERE h.MONTH <= (SELECT LAST_CLOSED_MONTH FROM CFO_INTEL.RAW.CONFIG);
ALTER VIEW HEADCOUNT_V ADD ROW ACCESS POLICY ENTITY_RAP ON (ENTITY_ID);

-- Full-year outlook: closed months (actual) + Snowpark driver forecast for open
-- months (at the latest closed month's average rate), against budget and the
-- Q2 reforecast. Eliminations: the open months eliminate the planned billing.
CREATE OR REPLACE VIEW OUTLOOK COMMENT = 'Full-year outlook by entity and P&L account, USD' AS
WITH last AS (SELECT LAST_CLOSED_MONTH AS M FROM CFO_INTEL.RAW.CONFIG),
rate AS (SELECT f.CURRENCY, f.AVG_RATE FROM CFO_INTEL.RAW.FX_RATES f, last WHERE f.MONTH = last.M),
parts AS (
  SELECT ENTITY_ID, ACCOUNT, ACTUAL_USD AS YTD_USD, 0 AS FCST_USD, BUDGET_USD AS FY_BUDGET_USD, 0 AS Q2_USD
  FROM CFO_INTEL.FIN.BVA, last WHERE MONTH <= last.M
  UNION ALL
  SELECT ENTITY_ID, ACCOUNT, 0, 0, BUDGET_USD, 0 FROM CFO_INTEL.FIN.BVA, last WHERE MONTH > last.M
  UNION ALL
  SELECT d.ENTITY_ID, d.ACCOUNT, 0, ROUND(d.AMOUNT_LC * r.AVG_RATE, 2), 0, 0
  FROM CFO_INTEL.FIN.FORECAST_DRIVER d JOIN CFO_INTEL.RAW.ENTITIES e ON e.ENTITY_ID = d.ENTITY_ID JOIN rate r ON r.CURRENCY = e.CURRENCY
  UNION ALL
  SELECT 'ELIM', b.ACCOUNT, 0, b.AMOUNT_USD, 0, 0 FROM CFO_INTEL.FIN.ELIMINATIONS b, last WHERE b.SCENARIO = 'BUDGET' AND b.MONTH > last.M
  UNION ALL
  SELECT q.ENTITY_ID, q.ACCOUNT, 0, 0, 0, ROUND(q.AMOUNT_LC * fx.BUDGET_RATE, 2)
  FROM CFO_INTEL.RAW.FORECAST q JOIN CFO_INTEL.RAW.ENTITIES e ON e.ENTITY_ID = q.ENTITY_ID
  JOIN CFO_INTEL.RAW.FX_RATES fx ON fx.MONTH = q.MONTH AND fx.CURRENCY = e.CURRENCY, last WHERE q.MONTH > last.M
)
SELECT p.ENTITY_ID, COALESCE(e.ENTITY_NAME, 'Eliminations') AS ENTITY_NAME, p.ACCOUNT, a.ACCOUNT_NAME, a.REPORT_LINE, a.SORT_ORDER,
       IFF(a.ACCOUNT_TYPE = 'REVENUE', 1, -1) AS SIGN,
       SUM(p.YTD_USD) AS YTD_USD, SUM(p.FCST_USD) AS FCST_USD, SUM(p.YTD_USD) + SUM(p.FCST_USD) AS OUTLOOK_USD,
       SUM(p.FY_BUDGET_USD) AS FY_BUDGET_USD, SUM(p.Q2_USD) AS Q2_REFORECAST_OPEN_USD
FROM parts p
JOIN CFO_INTEL.RAW.CHART_OF_ACCOUNTS a ON a.ACCOUNT = p.ACCOUNT AND a.ACCOUNT_TYPE IN ('REVENUE', 'EXPENSE')
LEFT JOIN CFO_INTEL.RAW.ENTITIES e ON e.ENTITY_ID = p.ENTITY_ID
GROUP BY p.ENTITY_ID, e.ENTITY_NAME, p.ACCOUNT, a.ACCOUNT_NAME, a.REPORT_LINE, a.SORT_ORDER, a.ACCOUNT_TYPE;
ALTER VIEW OUTLOOK ADD ROW ACCESS POLICY ENTITY_RAP ON (ENTITY_ID);

CREATE OR REPLACE VIEW FORECAST_RUNS COMMENT = 'When the Snowpark forecast last ran, and how many lines it wrote' AS
SELECT MAX(RUN_AT) AS RUN_AT, COUNT(*) AS LINES, MIN(MONTH) AS FIRST_MONTH, MAX(MONTH) AS LAST_MONTH FROM CFO_INTEL.FIN.FORECAST_DRIVER;

-- --------------------------------------------------------------------------
-- 6. Semantic view and Cortex Agent for finance questions
-- --------------------------------------------------------------------------
CREATE OR REPLACE SEMANTIC VIEW FINANCE_SV
  TABLES (
    PL AS CFO_INTEL.APP.PL_LINES COMMENT = 'Consolidated P&L lines by month, entity, cost center and account, actual versus budget in USD. Months January to October 2026 are closed.',
    NII AS CFO_INTEL.APP.NII_RATE_VOLUME COMMENT = 'Net interest income drivers: balances, rates and the rate/volume split of the NII variance',
    IC AS CFO_INTEL.APP.IC_MATCHES COMMENT = 'Intercompany billings from Shared Services with both sides and any unreconciled difference'
  )
  FACTS (
    PL.ACTUAL_SIGNED AS ACTUAL_SIGNED_USD COMMENT = 'Actual in USD, revenue positive and expense negative',
    PL.BUDGET_SIGNED AS BUDGET_SIGNED_USD COMMENT = 'Budget in USD, revenue positive and expense negative',
    PL.ACTUAL_AMOUNT AS ACTUAL_USD COMMENT = 'Actual in USD as booked (expenses positive)',
    PL.BUDGET_AMOUNT AS BUDGET_USD COMMENT = 'Budget in USD as planned (expenses positive)',
    PL.VARIANCE AS VARIANCE_USD COMMENT = 'Favorable (+) or unfavorable (-) variance to budget in USD',
    PL.VARIANCE_CC AS VARIANCE_CC_USD COMMENT = 'Variance at budget FX rates (constant currency)',
    PL.FX_EFFECT AS FX_EFFECT_USD COMMENT = 'Part of the variance caused by FX translation',
    NII.VOLUME_EFFECT AS VOLUME_EFFECT_USD COMMENT = 'NII variance from balances differing from plan (favorable +)',
    NII.RATE_EFFECT AS RATE_EFFECT_USD COMMENT = 'NII variance from rates differing from plan (favorable +)',
    NII.ACTUAL_BALANCE AS AVG_BALANCE_M COMMENT = 'Actual average balance in local millions',
    NII.PLAN_BALANCE AS BUDGET_BALANCE_M COMMENT = 'Budget average balance in local millions',
    IC.IC_DIFFERENCE AS DIFFERENCE COMMENT = 'Seller amount minus buyer amount, USD',
    IC.IC_SELLER_AMOUNT AS SELLER_AMOUNT COMMENT = 'Amount billed by the seller, USD',
    IC.IC_BUYER_AMOUNT AS BUYER_AMOUNT COMMENT = 'Amount booked by the buyer, USD'
  )
  DIMENSIONS (
    PL.MONTH AS MONTH COMMENT = 'First day of the fiscal month',
    PL.QUARTER AS QUARTER COMMENT = 'Fiscal quarter, for example Q3 2026 (July to September)' SAMPLE_VALUES ('Q1 2026', 'Q2 2026', 'Q3 2026', 'Q4 2026'),
    PL.ENTITY AS ENTITY_NAME COMMENT = 'Legal entity, or Eliminations for consolidation entries',
    PL.ENTITY_ID AS ENTITY_ID COMMENT = 'Entity code: MFG-US, MFG-UK, MFG-EU, MFG-CA, MFG-SS or ELIM',
    PL.COST_CENTER AS COST_CENTER_NAME COMMENT = 'Cost center name',
    PL.COST_CENTER_ID AS COST_CENTER_ID COMMENT = 'Cost center code, for example US-OPS-340',
    PL.VENDOR AS VENDOR COMMENT = 'Outsourced vendor behind a cost center, if any',
    PL.ACCOUNT_NAME AS ACCOUNT_NAME COMMENT = 'General ledger account name',
    PL.REPORT_LINE AS REPORT_LINE COMMENT = 'P&L report line' SAMPLE_VALUES ('Net interest income', 'Non-interest income', 'Non-interest expense', 'Provision for credit losses'),
    NII.NII_MONTH AS MONTH COMMENT = 'Month of the NII driver row',
    NII.NII_QUARTER AS QUARTER COMMENT = 'Fiscal quarter of the NII driver row',
    NII.NII_ENTITY AS ENTITY_NAME COMMENT = 'Entity of the NII driver row',
    NII.PRODUCT AS PRODUCT COMMENT = 'Balance sheet product' SAMPLE_VALUES ('Retail loans', 'Commercial loans', 'Retail deposits', 'Commercial deposits', 'Investment securities', 'Borrowings'),
    IC.IC_MONTH AS MONTH COMMENT = 'Month of the intercompany billing',
    IC.IC_BUYER AS BUYER_NAME COMMENT = 'Entity that was billed',
    IC.IC_STATUS AS STATUS COMMENT = 'Matched or Unreconciled' SAMPLE_VALUES ('Matched', 'Unreconciled'),
    IC.IC_NOTE AS NOTE COMMENT = 'Billing note'
  )
  METRICS (
    PL.ACTUAL_TOTAL AS SUM(PL.ACTUAL_SIGNED) COMMENT = 'Actual contribution to profit in USD (revenue minus expense)',
    PL.BUDGET_TOTAL AS SUM(PL.BUDGET_SIGNED) COMMENT = 'Budgeted contribution to profit in USD',
    PL.ACTUAL_SPEND AS SUM(PL.ACTUAL_AMOUNT) COMMENT = 'Actual amount as booked, USD; use for expense lines',
    PL.BUDGET_SPEND AS SUM(PL.BUDGET_AMOUNT) COMMENT = 'Budget amount as planned, USD; use for expense lines',
    PL.TOTAL_VARIANCE AS SUM(PL.VARIANCE) COMMENT = 'Favorable (+) or unfavorable (-) variance to budget, USD',
    PL.TOTAL_VARIANCE_CC AS SUM(PL.VARIANCE_CC) COMMENT = 'Constant-currency variance to budget, USD',
    PL.TOTAL_FX_EFFECT AS SUM(PL.FX_EFFECT) COMMENT = 'FX translation effect on the variance, USD',
    NII.TOTAL_VOLUME_EFFECT AS SUM(NII.VOLUME_EFFECT) COMMENT = 'NII variance from volume, USD',
    NII.TOTAL_RATE_EFFECT AS SUM(NII.RATE_EFFECT) COMMENT = 'NII variance from rate, USD',
    IC.TOTAL_IC_DIFFERENCE AS SUM(IC.IC_DIFFERENCE) COMMENT = 'Unreconciled intercompany difference, USD'
  )
  COMMENT = 'Synthetic finance data for Marrowind Financial Group, fiscal year 2026, closed through October 2026.';

CREATE OR REPLACE AGENT FINANCE_AGENT
  COMMENT = 'Finance assistant over synthetic consolidated P&L, budget and NII drivers'
  FROM SPECIFICATION $$
  models:
    orchestration: auto
  orchestration:
    budget:
      seconds: 60
      tokens: 16000
  instructions:
    system: >
      You answer questions from the finance team of Marrowind Financial Group (a fictional bank)
      about its fiscal year 2026 results. Books are closed January to October 2026. Q3 2026 means
      July to September 2026. All amounts are USD. A positive variance is favorable and a negative
      variance is unfavorable.
    orchestration: >
      Use the finance_data tool for every number. When explaining a variance, break it down by
      entity and cost center (or by product and rate versus volume for net interest income), and
      name the largest drivers. Exclude the Eliminations entity unless the question is about
      intercompany or consolidation. Mention unreconciled intercompany differences when they
      affect revenue.
    response: >
      Lead with a one-sentence answer, then up to four short bullets with the supporting figures,
      rounded to $0.1M. Do not give accounting or investment advice. Do not name any real company.
  tools:
    - tool_spec:
        type: cortex_analyst_text_to_sql
        name: finance_data
        description: Consolidated P&L, budget versus actual, NII rate/volume drivers and intercompany matches.
  tool_resources:
    finance_data:
      semantic_view: CFO_INTEL.APP.FINANCE_SV
      execution_environment:
        type: warehouse
        warehouse: CFO_INTEL_WH
  $$;

-- --------------------------------------------------------------------------
-- 7. Read-only grants for the UK controller persona (the row access policy
--    limits what it sees to its own entity)
-- --------------------------------------------------------------------------
GRANT SELECT ON VIEW PL_LINES TO ROLE CFO_INTEL_UK_ROLE;
GRANT SELECT ON VIEW BS_LINES TO ROLE CFO_INTEL_UK_ROLE;
GRANT SELECT ON VIEW IC_MATCHES TO ROLE CFO_INTEL_UK_ROLE;
GRANT SELECT ON VIEW NII_RATE_VOLUME TO ROLE CFO_INTEL_UK_ROLE;
GRANT SELECT ON VIEW HEADCOUNT_V TO ROLE CFO_INTEL_UK_ROLE;
GRANT SELECT ON VIEW OUTLOOK TO ROLE CFO_INTEL_UK_ROLE;
GRANT SELECT ON VIEW FORECAST_RUNS TO ROLE CFO_INTEL_UK_ROLE;
GRANT SELECT ON SEMANTIC VIEW FINANCE_SV TO ROLE CFO_INTEL_UK_ROLE;
GRANT USAGE ON AGENT FINANCE_AGENT TO ROLE CFO_INTEL_UK_ROLE;

-- Quick check: consolidated Q3 2026 pre-tax income versus budget, USD millions.
SELECT ROUND(SUM(ACTUAL_SIGNED_USD) / 1e6, 1) AS ACTUAL_M, ROUND(SUM(BUDGET_SIGNED_USD) / 1e6, 1) AS BUDGET_M
FROM CFO_INTEL.APP.PL_LINES WHERE QUARTER = 'Q3 2026';

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
