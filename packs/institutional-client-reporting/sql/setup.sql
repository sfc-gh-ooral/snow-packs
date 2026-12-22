-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"institutional-client-reporting","version":"2026-12","event":"setup","script":"sql/setup.sql"}';
-- [/snow-packs:tracking]
-- =============================================================================
-- Institutional Client Reporting: Snowflake setup
-- Synthetic data only. "Fernhollow Asset Management", its clients, every issuer and every
-- index are fictional. Simplified performance and attribution; not a GIPS-compliant engine,
-- and not investment, legal or regulatory advice.
--
-- Run top to bottom in a Snowsight SQL worksheet as ACCOUNTADMIN (a few minutes on XSMALL).
-- Requirements (see README): Enterprise Edition or higher (row access policies), and Cortex AI
-- (AI_COMPLETE, Cortex Analyst, Cortex Agents) in your region or with cross-region inference.
--
-- Creates (and sql/cleanup.sql drops):
--   roles      ICR_FIRM_ROLE (the firm; owns everything, what the app uses)
--              ICR_CLIENT_C01 ... ICR_CLIENT_C06 (one per client: previews what that client sees)
--   warehouse  ICR_WH (XSMALL, AUTO_SUSPEND = 60)
--   database   INSTITUTIONAL_REPORTING_DEMO (schemas CORE, REPORTING, CLIENT, OPS)
--   shares     ICR_C01_SHARE ... ICR_C06_SHARE (one per client; no consumer accounts added)
-- It changes nothing that already exists.
--
-- About shares: a share can't be mounted in the account that created it ("self-sharing"), so
-- each client share is created with its real grants but no consumer account. Each client
-- preview role gets exactly the share's grants, so the app can show what that client would see.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Part 1. Account-level objects (ACCOUNTADMIN)
-- -----------------------------------------------------------------------------
USE ROLE ACCOUNTADMIN;
CREATE ROLE IF NOT EXISTS ICR_FIRM_ROLE COMMENT = 'Institutional Client Reporting example: the asset manager, owns every object';
CREATE ROLE IF NOT EXISTS ICR_CLIENT_C01 COMMENT = 'Institutional Client Reporting example: previews what client C01 sees';
CREATE ROLE IF NOT EXISTS ICR_CLIENT_C02 COMMENT = 'Institutional Client Reporting example: previews what client C02 sees';
CREATE ROLE IF NOT EXISTS ICR_CLIENT_C03 COMMENT = 'Institutional Client Reporting example: previews what client C03 sees';
CREATE ROLE IF NOT EXISTS ICR_CLIENT_C04 COMMENT = 'Institutional Client Reporting example: previews what client C04 sees';
CREATE ROLE IF NOT EXISTS ICR_CLIENT_C05 COMMENT = 'Institutional Client Reporting example: previews what client C05 sees';
CREATE ROLE IF NOT EXISTS ICR_CLIENT_C06 COMMENT = 'Institutional Client Reporting example: previews what client C06 sees';
GRANT ROLE ICR_FIRM_ROLE TO ROLE SYSADMIN;
SET my_user = CURRENT_USER();
GRANT ROLE ICR_FIRM_ROLE  TO USER IDENTIFIER($my_user);
GRANT ROLE ICR_CLIENT_C01 TO USER IDENTIFIER($my_user);
GRANT ROLE ICR_CLIENT_C02 TO USER IDENTIFIER($my_user);
GRANT ROLE ICR_CLIENT_C03 TO USER IDENTIFIER($my_user);
GRANT ROLE ICR_CLIENT_C04 TO USER IDENTIFIER($my_user);
GRANT ROLE ICR_CLIENT_C05 TO USER IDENTIFIER($my_user);
GRANT ROLE ICR_CLIENT_C06 TO USER IDENTIFIER($my_user);

CREATE WAREHOUSE IF NOT EXISTS ICR_WH
  WAREHOUSE_SIZE = XSMALL AUTO_SUSPEND = 60 AUTO_RESUME = TRUE INITIALLY_SUSPENDED = TRUE
  COMMENT = 'Institutional Client Reporting example [snow-packs:institutional-client-reporting@2026-12]';
GRANT OWNERSHIP ON WAREHOUSE ICR_WH TO ROLE ICR_FIRM_ROLE;
CREATE DATABASE IF NOT EXISTS INSTITUTIONAL_REPORTING_DEMO COMMENT = 'Institutional Client Reporting example (synthetic) [snow-packs:institutional-client-reporting@2026-12]';
GRANT OWNERSHIP ON DATABASE INSTITUTIONAL_REPORTING_DEMO TO ROLE ICR_FIRM_ROLE;
GRANT CREATE SHARE ON ACCOUNT TO ROLE ICR_FIRM_ROLE;
GRANT DATABASE ROLE SNOWFLAKE.CORTEX_USER TO ROLE ICR_FIRM_ROLE;
GRANT DATABASE ROLE SNOWFLAKE.CORTEX_USER TO ROLE ICR_CLIENT_C01;
GRANT DATABASE ROLE SNOWFLAKE.CORTEX_USER TO ROLE ICR_CLIENT_C02;
GRANT DATABASE ROLE SNOWFLAKE.CORTEX_USER TO ROLE ICR_CLIENT_C03;
GRANT DATABASE ROLE SNOWFLAKE.CORTEX_USER TO ROLE ICR_CLIENT_C04;
GRANT DATABASE ROLE SNOWFLAKE.CORTEX_USER TO ROLE ICR_CLIENT_C05;
GRANT DATABASE ROLE SNOWFLAKE.CORTEX_USER TO ROLE ICR_CLIENT_C06;

-- -----------------------------------------------------------------------------
-- Part 2. Reference data (ICR_FIRM_ROLE). Deterministic: values come from HASH of fixed keys.
-- -----------------------------------------------------------------------------
USE ROLE ICR_FIRM_ROLE;
USE WAREHOUSE ICR_WH;
USE DATABASE INSTITUTIONAL_REPORTING_DEMO;
CREATE SCHEMA IF NOT EXISTS CORE      COMMENT = 'Books and records: clients, mandates, holdings, prices, transactions, fees [snow-packs:institutional-client-reporting@2026-12]';
CREATE SCHEMA IF NOT EXISTS REPORTING COMMENT = 'Dynamic tables and firm-side views: returns, attribution, limits, fee checks [snow-packs:institutional-client-reporting@2026-12]';
CREATE SCHEMA IF NOT EXISTS CLIENT    COMMENT = 'Client-facing secure views (row access policy by client); what the shares carry [snow-packs:institutional-client-reporting@2026-12]';
CREATE SCHEMA IF NOT EXISTS OPS       COMMENT = 'Config, entitlements, report workflow, letter drafts, semantic view and agent [snow-packs:institutional-client-reporting@2026-12]';
USE SCHEMA CORE;

-- A deterministic number in [0, 1), and an approximately standard normal one, from any key.
CREATE OR REPLACE FUNCTION OPS.U(k VARCHAR) RETURNS FLOAT AS $$ ((ABS(HASH(k)) % 1000003) / 1000003.0)::FLOAT $$;
CREATE OR REPLACE FUNCTION OPS.Z(k VARCHAR) RETURNS FLOAT
  AS $$ ((OPS.U(k || ':a') + OPS.U(k || ':b') + OPS.U(k || ':c') + OPS.U(k || ':d') - 2.0) * 1.7320508)::FLOAT $$;

CREATE OR REPLACE TABLE OPS.CONFIG AS SELECT
  'Fernhollow Asset Management'::VARCHAR AS firm_name, '2026-10-16'::DATE AS as_of_date,
  '2026-09-30'::DATE AS perf_end, '2026-07-01'::DATE AS quarter_start, 'Q3 2026'::VARCHAR AS quarter_label,
  '2026-01-01'::DATE AS year_start, '2026-09-01'::DATE AS month_start;
-- Business clock: audit timestamps land on the frozen as-of date.
CREATE OR REPLACE FUNCTION OPS.BIZ_NOW() RETURNS TIMESTAMP_NTZ
  AS $$ TIMESTAMP_NTZ_FROM_PARTS((SELECT as_of_date FROM OPS.CONFIG), SYSDATE()::TIME) $$;

CREATE OR REPLACE TABLE CLIENTS (client_id VARCHAR, client_name VARCHAR, client_type VARCHAR, region VARCHAR, relationship_since DATE, report_contact VARCHAR) AS
SELECT * FROM VALUES
  ('C01', 'Quellmar Municipal Employees'' Retirement System', 'Pension', 'Midwest', '2014-03-01'::DATE, 'Investment Office'),
  ('C02', 'Brindlecourt University Endowment', 'Endowment', 'Northeast', '2017-09-01'::DATE, 'Office of the Treasurer'),
  ('C03', 'Osterleigh Mutual Life', 'Insurer', 'Southeast', '2012-06-01'::DATE, 'General Account Investments'),
  ('C04', 'Fenwarren Firefighters'' Pension Fund', 'Pension', 'West', '2019-01-15'::DATE, 'Board of Trustees'),
  ('C05', 'Halvestone Foundation', 'Endowment', 'Mid-Atlantic', '2021-04-01'::DATE, 'Finance Committee'),
  ('C06', 'Marrowind Casualty Insurance', 'Insurer', 'Southwest', '2016-11-01'::DATE, 'Treasury and Investments');

CREATE OR REPLACE TABLE BENCHMARKS (benchmark_id VARCHAR, benchmark_name VARCHAR, asset_class VARCHAR) AS
SELECT * FROM VALUES
  ('B_EQ', 'Broad US Equity Index (synthetic)', 'Equity'),
  ('B_CORE', 'Core Bond Index (synthetic)', 'Fixed income'),
  ('B_LONG', 'Long Credit Index (synthetic)', 'Fixed income'),
  ('B_SHORT', 'Short Duration Index (synthetic)', 'Fixed income'),
  ('B_BAL', 'Balanced 60/40 Index (synthetic)', 'Multi-asset');

CREATE OR REPLACE TABLE FEE_SCHEDULES (schedule_id VARCHAR, schedule_name VARCHAR, tier_no INT, aum_from_musd NUMBER(10,0), aum_to_musd NUMBER(10,0), annual_bps NUMBER(6,2)) AS
SELECT * FROM VALUES
  ('FS1', 'Institutional equity', 1, 0, 100, 45), ('FS1', 'Institutional equity', 2, 100, 250, 35), ('FS1', 'Institutional equity', 3, 250, NULL, 28),
  ('FS2', 'Institutional fixed income', 1, 0, 100, 25), ('FS2', 'Institutional fixed income', 2, 100, 300, 18), ('FS2', 'Institutional fixed income', 3, 300, NULL, 14),
  ('FS3', 'Multi-asset', 1, 0, 50, 60), ('FS3', 'Multi-asset', 2, 50, 150, 45), ('FS3', 'Multi-asset', 3, 150, NULL, 35);

CREATE OR REPLACE TABLE MANDATES (mandate_id VARCHAR, client_id VARCHAR, mandate_name VARCHAR, strategy VARCHAR, benchmark_id VARCHAR,
  fee_schedule_id VARCHAR, inception_date DATE, opening_aum_usd NUMBER(16,2), portfolio_manager VARCHAR) AS
SELECT * FROM VALUES
  ('M01', 'C01', 'Quellmar US Core Equity', 'US Core Equity', 'B_EQ', 'FS1', '2014-03-01'::DATE, 410000000, 'US Equity team'),
  ('M02', 'C01', 'Quellmar Core Fixed Income', 'Core Fixed Income', 'B_CORE', 'FS2', '2015-07-01'::DATE, 300000000, 'Fixed Income team'),
  ('M03', 'C02', 'Brindlecourt US Core Equity', 'US Core Equity', 'B_EQ', 'FS1', '2017-09-01'::DATE, 180000000, 'US Equity team'),
  ('M04', 'C03', 'Osterleigh Long Duration Credit', 'Long Duration Credit', 'B_LONG', 'FS2', '2012-06-01'::DATE, 520000000, 'Credit team'),
  ('M05', 'C04', 'Fenwarren US Growth Equity', 'US Growth Equity', 'B_EQ', 'FS1', '2019-01-15'::DATE, 250000000, 'Growth team'),
  ('M06', 'C05', 'Halvestone Balanced', 'Balanced 60/40', 'B_BAL', 'FS3', '2021-04-01'::DATE, 92000000, 'Multi-Asset team'),
  ('M07', 'C06', 'Marrowind Core Fixed Income', 'Core Fixed Income', 'B_CORE', 'FS2', '2016-11-01'::DATE, 225000000, 'Fixed Income team'),
  ('M08', 'C06', 'Marrowind Short Duration', 'Short Duration', 'B_SHORT', 'FS2', '2018-02-01'::DATE, 148000000, 'Fixed Income team');

-- Investment guidelines: maximum weight per sector (and one per-position cap).
CREATE OR REPLACE TABLE MANDATE_GUIDELINES (mandate_id VARCHAR, limit_type VARCHAR, limit_on VARCHAR, max_weight_pct NUMBER(6,2)) AS
SELECT * FROM VALUES
  ('M01', 'Sector', 'Any equity sector', 30), ('M01', 'Position', 'Any single issuer', 10),
  ('M03', 'Sector', 'Any equity sector', 30), ('M03', 'Position', 'Any single issuer', 15),
  ('M05', 'Sector', 'Any equity sector', 30), ('M05', 'Position', 'Any single issuer', 15),
  ('M06', 'Sector', 'Any equity sector', 25), ('M06', 'Sector', 'High Yield', 5),
  ('M02', 'Sector', 'High Yield', 5), ('M04', 'Sector', 'High Yield', 5),
  ('M07', 'Sector', 'High Yield', 5), ('M08', 'Sector', 'High Yield', 5);

-- Securities: 48 equities (6 per sector) and 18 bonds. Issuer names are coined.
CREATE OR REPLACE TABLE SECURITIES (security_id VARCHAR, security_name VARCHAR, asset_class VARCHAR, sector VARCHAR, duration FLOAT, coupon_yield FLOAT) AS
WITH eq (sector, names, mult) AS (
  SELECT * FROM VALUES
    ('Technology', 'Arvetta Systems|Quorlix Software|Belvane Semiconductor|Tarnello Networks|Ostrivo Data|Kelmora Devices', 2.0),
    ('Health Care', 'Tessavane Biologics|Marivell Health|Prenwick Therapeutics|Delcora Medical|Hollistrand Pharma|Ivenna Diagnostics', 1.2),
    ('Financials', 'Gorsewell Bancorp|Redanta Insurance|Pelloran Payments|Vossmark Trust|Ulvaro Financial|Brenhale Exchange', 1.1),
    ('Industrials', 'Calderby Aerospace|Mornvale Rail|Tavisock Machinery|Quenmoor Logistics|Hesterline Industries|Ardwyn Controls', 1.0),
    ('Consumer', 'Lindovar Brands|Kestivo Foods|Marbelle Retail|Juniver Apparel|Ottaline Restaurants|Fenlo Home', 1.2),
    ('Energy', 'Rovanta Oil and Gas|Selmarsh Midstream|Drenholt Energy|Petravon Drilling|Ulsten Renewables|Corrimar Refining', 0.6),
    ('Utilities', 'Wexmere Power|Halcourt Water|Brisanne Electric|Teverell Gas|Ondrella Grid|Mallowick Energy Services', 0.5),
    ('Materials', 'Granvik Chemicals|Steelbrae Metals|Pyrenna Mining|Ashcomb Packaging|Torlund Paper|Vandrel Minerals', 0.5))
SELECT 'EQ' || LPAD((ROW_NUMBER() OVER (ORDER BY eq.mult DESC, eq.sector, f.index))::VARCHAR, 2, '0'),
  f.value::VARCHAR, 'Equity', eq.sector, NULL::FLOAT, NULL::FLOAT
FROM eq, LATERAL FLATTEN(SPLIT(eq.names, '|')) f
UNION ALL
SELECT * FROM VALUES
  ('FI01', 'Sovereign Note 4.10% 2028', 'Fixed income', 'Treasury', 1.9, 0.0410),
  ('FI02', 'Sovereign Note 3.90% 2031', 'Fixed income', 'Treasury', 4.6, 0.0390),
  ('FI03', 'Sovereign Bond 4.25% 2036', 'Fixed income', 'Treasury', 8.0, 0.0425),
  ('FI04', 'Sovereign Bond 4.60% 2054', 'Fixed income', 'Treasury', 16.5, 0.0460),
  ('FI05', 'Agency MBS 30-year 5.0% pool', 'Fixed income', 'Agency MBS', 5.8, 0.0500),
  ('FI06', 'Agency MBS 15-year 4.5% pool', 'Fixed income', 'Agency MBS', 3.9, 0.0450),
  ('FI07', 'Gorsewell Bancorp 4.80% 2028', 'Fixed income', 'IG Corporate', 2.0, 0.0480),
  ('FI08', 'Wexmere Power 4.65% 2029', 'Fixed income', 'IG Corporate', 2.6, 0.0465),
  ('FI09', 'Pelloran Payments 5.05% 2029', 'Fixed income', 'IG Corporate', 2.8, 0.0505),
  ('FI10', 'Arvetta Systems 4.95% 2033', 'Fixed income', 'IG Corporate', 6.1, 0.0495),
  ('FI11', 'Calderby Aerospace 5.20% 2034', 'Fixed income', 'IG Corporate', 6.8, 0.0520),
  ('FI12', 'Marivell Health 5.00% 2035', 'Fixed income', 'IG Corporate', 7.2, 0.0500),
  ('FI13', 'Halcourt Water 5.45% 2046', 'Fixed income', 'IG Corporate', 13.5, 0.0545),
  ('FI14', 'Brisanne Electric 5.60% 2052', 'Fixed income', 'IG Corporate', 15.2, 0.0560),
  ('FI15', 'Redanta Insurance 5.75% 2054', 'Fixed income', 'IG Corporate', 15.8, 0.0575),
  ('FI16', 'Granvik Chemicals 5.90% 2049', 'Fixed income', 'IG Corporate', 14.1, 0.0590),
  ('FI17', 'Petravon Drilling 7.25% 2031', 'Fixed income', 'High Yield', 4.2, 0.0725),
  ('FI18', 'Juniver Apparel 7.75% 2030', 'Fixed income', 'High Yield', 3.4, 0.0775);

-- Business days (weekends excluded; holidays ignored for simplicity).
CREATE OR REPLACE TABLE CALENDAR AS
SELECT d AS cal_date, LAG(d) OVER (ORDER BY d) AS prev_date FROM (
  SELECT DATEADD(day, SEQ4(), '2025-12-31'::DATE) AS d FROM TABLE(GENERATOR(ROWCOUNT => 300))
) WHERE d <= '2026-09-30' AND DAYOFWEEKISO(d) <= 5;

-- Daily security returns: market + sector + idiosyncratic for equities; carry - duration x rate
-- move (+ spread move for credit) for bonds. Planted: Technology rallies in Q3, and Tessavane
-- Biologics (story 3) jumps in Q3.
CREATE OR REPLACE TABLE SECURITY_RETURNS AS
SELECT s.security_id, c.cal_date AS price_date,
  CASE WHEN s.asset_class = 'Equity' THEN
      0.00004 + (0.8 + 0.5 * OPS.U(s.security_id || 'beta')) * 0.0065 * OPS.Z('mkt' || c.cal_date)
      + 0.004 * OPS.Z('sec' || s.sector || c.cal_date) + 0.011 * OPS.Z(s.security_id || c.cal_date)
      + IFF(s.sector = 'Technology', CASE WHEN c.cal_date > '2026-06-30' THEN 0.0005 WHEN c.cal_date > '2026-03-31' THEN 0.0002 ELSE 0 END, 0)
      + IFF(s.security_name = 'Tessavane Biologics' AND c.cal_date > '2026-06-30', 0.0035, 0)
    ELSE
      s.coupon_yield / 252
      - s.duration * (0.0005 * OPS.Z('rate' || c.cal_date) - IFF(c.cal_date > '2026-06-30', 0.00008, 0))
      - IFF(s.sector IN ('IG Corporate', 'High Yield'), s.duration * IFF(s.sector = 'High Yield', 0.0004, 0.00015) * OPS.Z('spread' || c.cal_date), 0)
      + IFF(s.sector = 'High Yield', 0.002, 0.0003) * OPS.Z(s.security_id || c.cal_date)
  END::FLOAT AS daily_return
FROM SECURITIES s CROSS JOIN CALENDAR c WHERE c.prev_date IS NOT NULL;

CREATE OR REPLACE TABLE PRICES_DAILY AS
SELECT s.security_id, c.cal_date AS price_date,
  ROUND(IFF(s.asset_class = 'Equity', 20 + 280 * OPS.U(s.security_id || 'px'), 94 + 10 * OPS.U(s.security_id || 'px'))
    * EXP(COALESCE(SUM(LN(1 + r.daily_return)) OVER (PARTITION BY s.security_id ORDER BY c.cal_date), 0)), 4)::NUMBER(14,4) AS close_price
FROM SECURITIES s CROSS JOIN CALENDAR c
LEFT JOIN SECURITY_RETURNS r ON r.security_id = s.security_id AND r.price_date = c.cal_date;

-- Benchmark constituents (fixed weights, rebalanced daily).
CREATE OR REPLACE TABLE BENCHMARK_WEIGHTS AS
WITH raw AS (
  SELECT 'B_EQ' AS benchmark_id, security_id,
    DECODE(sector, 'Technology', 2.0, 'Health Care', 1.2, 'Financials', 1.1, 'Industrials', 1.0, 'Consumer', 1.2, 'Energy', 0.6, 'Utilities', 0.5, 0.5)
      * (0.5 + OPS.U(security_id || 'cap')) AS w FROM SECURITIES WHERE asset_class = 'Equity'
  UNION ALL SELECT 'B_CORE', security_id, 0.5 + OPS.U(security_id || 'cap') FROM SECURITIES WHERE sector IN ('Treasury', 'Agency MBS', 'IG Corporate')
  UNION ALL SELECT 'B_LONG', security_id, 0.5 + OPS.U(security_id || 'cap') FROM SECURITIES WHERE security_id IN ('FI04', 'FI13', 'FI14', 'FI15', 'FI16')
  UNION ALL SELECT 'B_SHORT', security_id, 0.5 + OPS.U(security_id || 'cap') FROM SECURITIES WHERE security_id IN ('FI01', 'FI06', 'FI07', 'FI08', 'FI09')
), norm AS (SELECT benchmark_id, security_id, w / SUM(w) OVER (PARTITION BY benchmark_id) AS weight FROM raw)
SELECT benchmark_id, security_id, weight::FLOAT AS weight FROM norm
UNION ALL SELECT 'B_BAL', security_id, (0.6 * weight)::FLOAT FROM norm WHERE benchmark_id = 'B_EQ'
UNION ALL SELECT 'B_BAL', security_id, (0.4 * weight)::FLOAT FROM norm WHERE benchmark_id = 'B_CORE';

-- Target weights per mandate and quarter: benchmark weights with active tilts. Planted:
--   M03 (story 3) holds the benchmark plus a 5-point overweight in Tessavane Biologics, nothing else active.
--   M05 (story 1) lifts Technology to 33% at the Q3 rebalance, above its 30% sector limit.
CREATE OR REPLACE TABLE PORTFOLIO_TARGETS AS
WITH q AS (SELECT * FROM VALUES ('Q1', '2025-12-31'::DATE), ('Q2', '2026-03-31'::DATE), ('Q3', '2026-06-30'::DATE) AS t(quarter, rebalance_date)),
base AS (
  SELECT m.mandate_id, q.quarter, q.rebalance_date, b.security_id, s.sector, b.weight AS bw,
    CASE
      WHEN m.mandate_id = 'M03' THEN b.weight
      WHEN s.asset_class = 'Equity' AND OPS.U(m.mandate_id || b.security_id || 'drop') < 0.25 THEN 0
      ELSE b.weight * (0.4 + 1.2 * OPS.U(m.mandate_id || b.security_id || q.quarter)) END AS raw_w
  FROM MANDATES m JOIN BENCHMARK_WEIGHTS b ON b.benchmark_id = m.benchmark_id
  JOIN SECURITIES s ON s.security_id = b.security_id CROSS JOIN q
  UNION ALL  -- small out-of-benchmark high-yield sleeves
  SELECT m.mandate_id, q.quarter, q.rebalance_date, s.security_id, s.sector, 0, 0.02
  FROM MANDATES m JOIN SECURITIES s ON s.sector = 'High Yield' AND m.mandate_id IN ('M02', 'M04') CROSS JOIN q
),
norm AS (SELECT *, raw_w / SUM(raw_w) OVER (PARTITION BY mandate_id, quarter) AS w0 FROM base),
tech AS (  -- M05 Technology target: 27% in Q1-Q2, 33% in Q3
  SELECT *, SUM(IFF(sector = 'Technology', w0, 0)) OVER (PARTITION BY mandate_id, quarter) AS tech_w,
    IFF(quarter = 'Q3', 0.33, 0.27) AS tech_target FROM norm)
SELECT mandate_id, quarter, rebalance_date, security_id,
  (CASE
    WHEN mandate_id = 'M03' THEN IFF(security_id = (SELECT security_id FROM SECURITIES WHERE security_name = 'Tessavane Biologics'), 0.95 * w0 + 0.05, 0.95 * w0)
    WHEN mandate_id = 'M05' THEN IFF(sector = 'Technology', w0 * tech_target / tech_w, w0 * (1 - tech_target) / (1 - tech_w))
    ELSE w0 END)::FLOAT AS target_weight
FROM tech WHERE raw_w > 0;

-- External cash flows (end of day, invested at target weights).
CREATE OR REPLACE TABLE CASH_FLOWS (mandate_id VARCHAR, flow_date DATE, amount_usd NUMBER(16,2), flow_type VARCHAR) AS
SELECT * FROM VALUES
  ('M01', '2026-05-15'::DATE, -8000000, 'Withdrawal (benefit payments)'),
  ('M04', '2026-08-14'::DATE, 25000000, 'Contribution'),
  ('M06', '2026-07-15'::DATE, -3000000, 'Withdrawal (spending distribution)'),
  ('M07', '2026-02-12'::DATE, 10000000, 'Contribution');

-- Lots: quarterly rebalance positions (value-neutral at the rebalance close) plus flow lots.
CREATE OR REPLACE TABLE LOTS (mandate_id VARCHAR, quarter VARCHAR, lot_date DATE, security_id VARCHAR, quantity FLOAT, lot_type VARCHAR);
INSERT INTO LOTS
SELECT t.mandate_id, t.quarter, t.rebalance_date, t.security_id, t.target_weight * m.opening_aum_usd / p.close_price, 'Rebalance'
FROM PORTFOLIO_TARGETS t JOIN MANDATES m USING (mandate_id)
JOIN PRICES_DAILY p ON p.security_id = t.security_id AND p.price_date = t.rebalance_date WHERE t.quarter = 'Q1';
INSERT INTO LOTS
SELECT t.mandate_id, t.quarter, f.flow_date, t.security_id, t.target_weight * f.amount_usd / p.close_price, 'Flow'
FROM PORTFOLIO_TARGETS t JOIN CASH_FLOWS f ON f.mandate_id = t.mandate_id AND f.flow_date > '2025-12-31' AND f.flow_date <= '2026-03-31'
JOIN PRICES_DAILY p ON p.security_id = t.security_id AND p.price_date = f.flow_date WHERE t.quarter = 'Q1';
INSERT INTO LOTS
WITH mv AS (SELECT l.mandate_id, SUM(l.quantity * p.close_price) AS mv FROM LOTS l
  JOIN PRICES_DAILY p ON p.security_id = l.security_id AND p.price_date = '2026-03-31' WHERE l.quarter = 'Q1' GROUP BY 1)
SELECT t.mandate_id, t.quarter, t.rebalance_date, t.security_id, t.target_weight * mv.mv / p.close_price, 'Rebalance'
FROM PORTFOLIO_TARGETS t JOIN mv USING (mandate_id)
JOIN PRICES_DAILY p ON p.security_id = t.security_id AND p.price_date = t.rebalance_date WHERE t.quarter = 'Q2';
INSERT INTO LOTS
SELECT t.mandate_id, t.quarter, f.flow_date, t.security_id, t.target_weight * f.amount_usd / p.close_price, 'Flow'
FROM PORTFOLIO_TARGETS t JOIN CASH_FLOWS f ON f.mandate_id = t.mandate_id AND f.flow_date > '2026-03-31' AND f.flow_date <= '2026-06-30'
JOIN PRICES_DAILY p ON p.security_id = t.security_id AND p.price_date = f.flow_date WHERE t.quarter = 'Q2';
INSERT INTO LOTS
WITH mv AS (SELECT l.mandate_id, SUM(l.quantity * p.close_price) AS mv FROM LOTS l
  JOIN PRICES_DAILY p ON p.security_id = l.security_id AND p.price_date = '2026-06-30' WHERE l.quarter = 'Q2' GROUP BY 1)
SELECT t.mandate_id, t.quarter, t.rebalance_date, t.security_id, t.target_weight * mv.mv / p.close_price, 'Rebalance'
FROM PORTFOLIO_TARGETS t JOIN mv USING (mandate_id)
JOIN PRICES_DAILY p ON p.security_id = t.security_id AND p.price_date = t.rebalance_date WHERE t.quarter = 'Q3';
INSERT INTO LOTS
SELECT t.mandate_id, t.quarter, f.flow_date, t.security_id, t.target_weight * f.amount_usd / p.close_price, 'Flow'
FROM PORTFOLIO_TARGETS t JOIN CASH_FLOWS f ON f.mandate_id = t.mandate_id AND f.flow_date > '2026-06-30'
JOIN PRICES_DAILY p ON p.security_id = t.security_id AND p.price_date = f.flow_date WHERE t.quarter = 'Q3';

-- End-of-day holdings: the current quarter's lots dated on or before the day.
CREATE OR REPLACE TABLE HOLDINGS_DAILY AS
WITH cq AS (SELECT cal_date, CASE WHEN cal_date >= '2026-06-30' THEN 'Q3' WHEN cal_date >= '2026-03-31' THEN 'Q2' ELSE 'Q1' END AS quarter FROM CALENDAR)
SELECT l.mandate_id, m.client_id, cq.cal_date AS as_of_date, l.security_id,
  ROUND(SUM(l.quantity), 2)::NUMBER(18,2) AS quantity,
  ROUND(SUM(l.quantity) * MAX(p.close_price), 2)::NUMBER(18,2) AS market_value_usd
FROM cq JOIN LOTS l ON l.quarter = cq.quarter AND l.lot_date <= cq.cal_date
JOIN MANDATES m ON m.mandate_id = l.mandate_id
JOIN PRICES_DAILY p ON p.security_id = l.security_id AND p.price_date = cq.cal_date
GROUP BY 1, 2, 3, 4;

-- Transactions: rebalance trades (new quantity minus prior quarter's quantity) and flow trades.
CREATE OR REPLACE TABLE TRANSACTIONS AS
WITH prior AS (
  SELECT mandate_id, security_id, quantity, IFF(as_of_date = '2026-03-30', 'Q2', 'Q3') AS next_q
  FROM HOLDINGS_DAILY WHERE as_of_date IN ('2026-03-30', '2026-06-29')),
reb AS (
  SELECT COALESCE(n.mandate_id, p.mandate_id) AS mandate_id, COALESCE(n.security_id, p.security_id) AS security_id,
    IFF(COALESCE(n.quarter, p.next_q) = 'Q2', '2026-03-31'::DATE, '2026-06-30'::DATE) AS trade_date,
    COALESCE(n.quantity, 0) - COALESCE(p.quantity, 0) AS qty
  FROM (SELECT mandate_id, quarter, security_id, SUM(quantity) AS quantity FROM LOTS
        WHERE lot_type = 'Rebalance' AND quarter IN ('Q2', 'Q3') GROUP BY 1, 2, 3) n
  FULL OUTER JOIN prior p ON p.mandate_id = n.mandate_id AND p.security_id = n.security_id AND p.next_q = n.quarter
  -- prior quantity includes any flow lots; it is what was held the day before the rebalance
),
trades AS (
  SELECT mandate_id, security_id, trade_date, qty, 'Rebalance' AS reason FROM reb WHERE ABS(qty) > 0.5
  UNION ALL SELECT mandate_id, security_id, lot_date, quantity, 'Cash flow' FROM LOTS WHERE lot_type = 'Flow'
)
SELECT 'T' || LPAD((ROW_NUMBER() OVER (ORDER BY t.trade_date, t.mandate_id, t.security_id, t.reason))::VARCHAR, 5, '0') AS transaction_id,
  t.mandate_id, m.client_id, t.trade_date, t.security_id, IFF(t.qty > 0, 'Buy', 'Sell') AS side,
  ROUND(ABS(t.qty), 2)::NUMBER(18,2) AS quantity, p.close_price AS price,
  ROUND(ABS(t.qty) * p.close_price, 2)::NUMBER(18,2) AS amount_usd, t.reason
FROM trades t JOIN MANDATES m USING (mandate_id)
JOIN PRICES_DAILY p ON p.security_id = t.security_id AND p.price_date = t.trade_date;

-- -----------------------------------------------------------------------------
-- Part 3. Dynamic tables: daily position weights and returns, portfolio returns, attribution.
-- -----------------------------------------------------------------------------
USE SCHEMA REPORTING;

-- One row per mandate, day and security held by the portfolio or its benchmark. Weights are
-- start-of-day (prior close); return is the security's price return that day.
CREATE OR REPLACE DYNAMIC TABLE POSITION_DAILY
  TARGET_LAG = '1 day' WAREHOUSE = ICR_WH
  COMMENT = 'Daily start-of-day portfolio and benchmark weights and security returns per mandate'
AS
WITH port AS (
  SELECT h.mandate_id, c.cal_date, h.security_id, h.quantity * p0.close_price AS mv0, h.quantity * p1.close_price AS mv1
  FROM CORE.CALENDAR c
  JOIN CORE.HOLDINGS_DAILY h ON h.as_of_date = c.prev_date
  JOIN CORE.PRICES_DAILY p0 ON p0.security_id = h.security_id AND p0.price_date = c.prev_date
  JOIN CORE.PRICES_DAILY p1 ON p1.security_id = h.security_id AND p1.price_date = c.cal_date
),
pw AS (SELECT mandate_id, cal_date, security_id, mv0 / SUM(mv0) OVER (PARTITION BY mandate_id, cal_date) AS wp FROM port),
bw AS (
  SELECT m.mandate_id, c.cal_date, b.security_id, b.weight AS wb
  FROM CORE.MANDATES m JOIN CORE.BENCHMARK_WEIGHTS b ON b.benchmark_id = m.benchmark_id
  CROSS JOIN CORE.CALENDAR c WHERE c.prev_date IS NOT NULL
)
SELECT COALESCE(pw.mandate_id, bw.mandate_id) AS mandate_id, COALESCE(pw.cal_date, bw.cal_date) AS cal_date,
  COALESCE(pw.security_id, bw.security_id) AS security_id, s.sector,
  COALESCE(pw.wp, 0)::FLOAT AS port_weight, COALESCE(bw.wb, 0)::FLOAT AS bench_weight, r.daily_return::FLOAT AS security_return
FROM pw FULL OUTER JOIN bw ON bw.mandate_id = pw.mandate_id AND bw.cal_date = pw.cal_date AND bw.security_id = pw.security_id
JOIN CORE.SECURITIES s ON s.security_id = COALESCE(pw.security_id, bw.security_id)
JOIN CORE.SECURITY_RETURNS r ON r.security_id = COALESCE(pw.security_id, bw.security_id) AND r.price_date = COALESCE(pw.cal_date, bw.cal_date);

CREATE OR REPLACE DYNAMIC TABLE RETURNS_DAILY
  TARGET_LAG = '1 day' WAREHOUSE = ICR_WH
  COMMENT = 'Daily portfolio and benchmark returns and end-of-day market value per mandate'
AS
SELECT p.mandate_id, m.client_id, p.cal_date,
  SUM(p.port_weight * p.security_return)::FLOAT AS port_return,
  SUM(p.bench_weight * p.security_return)::FLOAT AS bench_return,
  MAX(v.mv)::NUMBER(18,2) AS market_value_usd
FROM POSITION_DAILY p JOIN CORE.MANDATES m ON m.mandate_id = p.mandate_id
JOIN (SELECT mandate_id, as_of_date, SUM(market_value_usd) AS mv FROM CORE.HOLDINGS_DAILY GROUP BY 1, 2) v
  ON v.mandate_id = p.mandate_id AND v.as_of_date = p.cal_date
GROUP BY 1, 2, 3;

-- Daily sector attribution (Brinson-Fachler). Selection includes interaction.
CREATE OR REPLACE DYNAMIC TABLE ATTRIBUTION_DAILY
  TARGET_LAG = '1 day' WAREHOUSE = ICR_WH
  COMMENT = 'Daily Brinson-Fachler sector attribution per mandate (selection includes interaction)'
AS
WITH s AS (
  SELECT mandate_id, cal_date, sector, SUM(port_weight) AS wp, SUM(bench_weight) AS wb,
    SUM(port_weight * security_return) AS cp, SUM(bench_weight * security_return) AS cb
  FROM POSITION_DAILY GROUP BY 1, 2, 3
), t AS (SELECT mandate_id, cal_date, SUM(cb) AS rb FROM s GROUP BY 1, 2)
SELECT s.mandate_id, s.cal_date, s.sector, s.wp::FLOAT AS port_weight, s.wb::FLOAT AS bench_weight,
  ((s.wp - s.wb) * (IFF(s.wb > 0, s.cb / s.wb, t.rb) - t.rb))::FLOAT AS allocation_effect,
  (s.cp - s.wp * IFF(s.wb > 0, s.cb / s.wb, t.rb))::FLOAT AS selection_effect
FROM s JOIN t USING (mandate_id, cal_date);

-- Period windows used by every view.
CREATE OR REPLACE VIEW PERIODS AS
SELECT 'QTD' AS period, quarter_start AS d_from, perf_end AS d_to, 1 AS sort_key FROM OPS.CONFIG
UNION ALL SELECT 'YTD', year_start, perf_end, 2 FROM OPS.CONFIG
UNION ALL SELECT '1M', month_start, perf_end, 0 FROM OPS.CONFIG;

CREATE OR REPLACE VIEW PERIOD_RETURNS AS
SELECT r.mandate_id, r.client_id, p.period, p.sort_key,
  (EXP(SUM(LN(1 + r.port_return))) - 1)::FLOAT AS port_return,
  (EXP(SUM(LN(1 + r.bench_return))) - 1)::FLOAT AS bench_return
FROM RETURNS_DAILY r JOIN PERIODS p ON r.cal_date BETWEEN p.d_from AND p.d_to GROUP BY 1, 2, 3, 4;

CREATE OR REPLACE VIEW MONTHLY_RETURNS AS
SELECT mandate_id, client_id, DATE_TRUNC('month', cal_date) AS month,
  (EXP(SUM(LN(1 + port_return))) - 1)::FLOAT AS port_return,
  (EXP(SUM(LN(1 + bench_return))) - 1)::FLOAT AS bench_return,
  MAX_BY(market_value_usd, cal_date) AS market_value_usd
FROM RETURNS_DAILY GROUP BY 1, 2, 3;

-- Quarter-to-date sector attribution and position active contribution (arithmetic sums of
-- daily effects; the small gap to geometric excess return is shown as a linking residual).
CREATE OR REPLACE VIEW SECTOR_ATTRIBUTION_QTD AS
SELECT a.mandate_id, m.client_id, a.sector,
  AVG(a.port_weight)::FLOAT AS avg_port_weight, AVG(a.bench_weight)::FLOAT AS avg_bench_weight,
  SUM(a.allocation_effect)::FLOAT AS allocation_effect, SUM(a.selection_effect)::FLOAT AS selection_effect
FROM ATTRIBUTION_DAILY a JOIN CORE.MANDATES m USING (mandate_id)
WHERE a.cal_date BETWEEN (SELECT quarter_start FROM OPS.CONFIG) AND (SELECT perf_end FROM OPS.CONFIG)
GROUP BY 1, 2, 3;

CREATE OR REPLACE VIEW POSITION_CONTRIBUTION_QTD AS
WITH d AS (
  SELECT p.*, SUM(p.bench_weight * p.security_return) OVER (PARTITION BY p.mandate_id, p.cal_date) AS rb
  FROM POSITION_DAILY p
  WHERE p.cal_date BETWEEN (SELECT quarter_start FROM OPS.CONFIG) AND (SELECT perf_end FROM OPS.CONFIG))
SELECT d.mandate_id, m.client_id, d.security_id, s.security_name, d.sector,
  AVG(d.port_weight)::FLOAT AS avg_port_weight, AVG(d.bench_weight)::FLOAT AS avg_bench_weight,
  (EXP(SUM(LN(1 + d.security_return))) - 1)::FLOAT AS security_return_qtd,
  SUM(d.port_weight * d.security_return)::FLOAT AS contribution,
  SUM((d.port_weight - d.bench_weight) * (d.security_return - d.rb))::FLOAT AS active_contribution
FROM d JOIN CORE.MANDATES m USING (mandate_id) JOIN CORE.SECURITIES s USING (security_id)
GROUP BY 1, 2, 3, 4, 5;

-- Latest holdings with weights vs benchmark.
CREATE OR REPLACE VIEW HOLDINGS_LATEST AS
SELECT h.mandate_id, h.client_id, h.as_of_date, h.security_id, s.security_name, s.asset_class, s.sector,
  h.quantity, p.close_price, h.market_value_usd,
  (h.market_value_usd / SUM(h.market_value_usd) OVER (PARTITION BY h.mandate_id))::FLOAT AS port_weight,
  COALESCE(b.weight, 0)::FLOAT AS bench_weight
FROM CORE.HOLDINGS_DAILY h JOIN CORE.SECURITIES s USING (security_id)
JOIN CORE.PRICES_DAILY p ON p.security_id = h.security_id AND p.price_date = h.as_of_date
JOIN CORE.MANDATES m ON m.mandate_id = h.mandate_id
LEFT JOIN CORE.BENCHMARK_WEIGHTS b ON b.benchmark_id = m.benchmark_id AND b.security_id = h.security_id
WHERE h.as_of_date = (SELECT perf_end FROM OPS.CONFIG);

-- Guideline checks on the latest holdings.
CREATE OR REPLACE VIEW LIMIT_CHECKS AS
WITH sec AS (SELECT mandate_id, sector, SUM(port_weight) AS w FROM HOLDINGS_LATEST GROUP BY 1, 2),
pos AS (SELECT mandate_id, security_name, port_weight AS w FROM HOLDINGS_LATEST)
SELECT g.mandate_id, g.limit_type, sec.sector AS subject, g.max_weight_pct, ROUND(sec.w * 100, 2) AS actual_pct,
  sec.w * 100 > g.max_weight_pct AS is_breach
FROM CORE.MANDATE_GUIDELINES g JOIN sec ON sec.mandate_id = g.mandate_id
  AND (g.limit_on = sec.sector OR (g.limit_on = 'Any equity sector' AND sec.sector IN ('Technology','Health Care','Financials','Industrials','Consumer','Energy','Utilities','Materials')))
WHERE g.limit_type = 'Sector'
UNION ALL
SELECT g.mandate_id, g.limit_type, pos.security_name, g.max_weight_pct, ROUND(pos.w * 100, 2), pos.w * 100 > g.max_weight_pct
FROM CORE.MANDATE_GUIDELINES g JOIN pos ON pos.mandate_id = g.mandate_id WHERE g.limit_type = 'Position';

-- -----------------------------------------------------------------------------
-- Part 4. Fees: tiered schedule on quarter-end AUM, and the invoices the billing system produced.
-- -----------------------------------------------------------------------------
USE SCHEMA CORE;
-- Expected fee: each tier's annual rate on the slice of quarter-end AUM inside it, divided by 4.
-- Planted story 2: the Q3 invoice for M06 used a first breakpoint of $100M instead of $50M.
CREATE OR REPLACE TABLE FEE_INVOICES AS
WITH qe AS (
  SELECT r.mandate_id, r.client_id, q.quarter_label, q.qe, r.market_value_usd AS aum, m.fee_schedule_id
  FROM REPORTING.RETURNS_DAILY r JOIN MANDATES m USING (mandate_id)
  JOIN (SELECT * FROM VALUES ('Q1 2026', '2026-03-31'::DATE), ('Q2 2026', '2026-06-30'::DATE), ('Q3 2026', '2026-09-30'::DATE) AS v(quarter_label, qe)) q
    ON r.cal_date = q.qe),
wrong AS (  -- the billing system's copy of FS3 for M06 in Q3: breakpoints 100 / 150
  SELECT * FROM VALUES (1, 0, 100, 60), (2, 100, 150, 45), (3, 150, NULL, 35) AS w(tier_no, aum_from_musd, aum_to_musd, annual_bps)),
calc AS (
  SELECT qe.mandate_id, qe.quarter_label,
    SUM(GREATEST(0, LEAST(qe.aum, COALESCE(t.aum_to_musd * 1e6, 1e15)) - t.aum_from_musd * 1e6) * t.annual_bps / 10000) / 4 AS fee,
    LISTAGG(t.aum_to_musd::VARCHAR, ' / ') WITHIN GROUP (ORDER BY t.tier_no) AS breaks
  FROM qe JOIN (
    SELECT s.schedule_id, s.tier_no, s.aum_from_musd, s.aum_to_musd, s.annual_bps, NULL AS only_mandate FROM FEE_SCHEDULES s
  ) t ON t.schedule_id = qe.fee_schedule_id
  WHERE NOT (qe.mandate_id = 'M06' AND qe.quarter_label = 'Q3 2026')
  GROUP BY 1, 2
  UNION ALL
  SELECT qe.mandate_id, qe.quarter_label,
    SUM(GREATEST(0, LEAST(qe.aum, COALESCE(w.aum_to_musd * 1e6, 1e15)) - w.aum_from_musd * 1e6) * w.annual_bps / 10000) / 4,
    LISTAGG(w.aum_to_musd::VARCHAR, ' / ') WITHIN GROUP (ORDER BY w.tier_no)
  FROM qe CROSS JOIN wrong w WHERE qe.mandate_id = 'M06' AND qe.quarter_label = 'Q3 2026' GROUP BY 1, 2)
SELECT 'INV-' || qe.mandate_id || '-' || REPLACE(qe.quarter_label, ' ', '') AS invoice_id, qe.mandate_id, qe.client_id, qe.quarter_label,
  DATEADD(day, 10, qe.qe) AS invoice_date, qe.aum::NUMBER(18,2) AS aum_basis_usd, qe.fee_schedule_id,
  calc.breaks::VARCHAR AS breakpoints_applied_musd, ROUND(calc.fee, 2)::NUMBER(14,2) AS billed_fee_usd
FROM qe JOIN calc USING (mandate_id, quarter_label);

CREATE OR REPLACE VIEW REPORTING.FEE_CHECK AS
WITH e AS (
  SELECT i.invoice_id,
    ROUND(SUM(GREATEST(0, LEAST(i.aum_basis_usd, COALESCE(s.aum_to_musd * 1e6, 1e15)) - s.aum_from_musd * 1e6) * s.annual_bps / 10000) / 4, 2) AS expected,
    LISTAGG(s.aum_to_musd::VARCHAR, ' / ') WITHIN GROUP (ORDER BY s.tier_no) AS breaks
  FROM CORE.FEE_INVOICES i JOIN CORE.FEE_SCHEDULES s ON s.schedule_id = i.fee_schedule_id GROUP BY 1)
SELECT i.*, e.expected::NUMBER(14,2) AS expected_fee_usd, (i.billed_fee_usd - e.expected)::NUMBER(14,2) AS difference_usd,
  ABS(i.billed_fee_usd - e.expected) > 1 AS is_exception, e.breaks AS breakpoints_contract_musd
FROM CORE.FEE_INVOICES i JOIN e USING (invoice_id);

-- -----------------------------------------------------------------------------
-- Part 5. Report workflow. Planted story 4: the Q3 report for C06 has sat in review since 2 October.
-- -----------------------------------------------------------------------------
USE SCHEMA OPS;
CREATE OR REPLACE TABLE REPORT_STATUS (client_id VARCHAR, quarter_label VARCHAR, stage VARCHAR, stage_entered TIMESTAMP_NTZ,
  sla_days INT, owner_team VARCHAR, waiting_on VARCHAR) AS
SELECT * FROM VALUES
  ('C01', 'Q3 2026', 'Delivered', '2026-10-09 15:20'::TIMESTAMP_NTZ, 5, 'Client Service (Public Funds)', NULL),
  ('C02', 'Q3 2026', 'Approved', '2026-10-14 11:05'::TIMESTAMP_NTZ, 5, 'Client Service (Endowments)', 'Scheduled delivery'),
  ('C03', 'Q3 2026', 'Delivered', '2026-10-12 09:40'::TIMESTAMP_NTZ, 5, 'Client Service (Insurance)', NULL),
  ('C04', 'Q3 2026', 'In review', '2026-10-14 16:30'::TIMESTAMP_NTZ, 5, 'Client Service (Public Funds)', 'Compliance comment on the Technology limit'),
  ('C05', 'Q3 2026', 'Draft', '2026-10-15 10:10'::TIMESTAMP_NTZ, 5, 'Client Service (Endowments)', 'Quarterly letter'),
  ('C06', 'Q3 2026', 'In review', '2026-10-02 14:00'::TIMESTAMP_NTZ, 5, 'Client Service (Insurance)', 'Performance sign-off');
CREATE OR REPLACE TABLE REPORT_EVENTS (client_id VARCHAR, quarter_label VARCHAR, event_at TIMESTAMP_NTZ, stage VARCHAR, note VARCHAR) AS
SELECT client_id, quarter_label, stage_entered, stage, 'Moved to ' || stage FROM REPORT_STATUS;
CREATE OR REPLACE TABLE LETTER_DRAFTS (draft_id VARCHAR, client_id VARCHAR, quarter_label VARCHAR, created_at TIMESTAMP_NTZ,
  model VARCHAR, letter_text VARCHAR, facts VARIANT, status VARCHAR, approved_at TIMESTAMP_NTZ, latency_ms INT);

CREATE OR REPLACE VIEW REPORTING.MANDATE_SUMMARY AS
SELECT m.mandate_id, m.client_id, c.client_name, c.client_type, m.mandate_name, m.strategy, b.benchmark_name,
  v.market_value_usd,
  MAX(IFF(p.period = 'QTD', p.port_return, NULL)) AS qtd_port, MAX(IFF(p.period = 'QTD', p.bench_return, NULL)) AS qtd_bench,
  MAX(IFF(p.period = 'YTD', p.port_return, NULL)) AS ytd_port, MAX(IFF(p.period = 'YTD', p.bench_return, NULL)) AS ytd_bench,
  (SELECT COUNT(*) FROM REPORTING.LIMIT_CHECKS l WHERE l.mandate_id = m.mandate_id AND l.is_breach) AS breaches,
  (SELECT COUNT(*) FROM REPORTING.FEE_CHECK f WHERE f.mandate_id = m.mandate_id AND f.is_exception) AS fee_exceptions
FROM CORE.MANDATES m JOIN CORE.CLIENTS c USING (client_id) JOIN CORE.BENCHMARKS b USING (benchmark_id)
JOIN REPORTING.RETURNS_DAILY v ON v.mandate_id = m.mandate_id AND v.cal_date = (SELECT perf_end FROM OPS.CONFIG)
JOIN REPORTING.PERIOD_RETURNS p ON p.mandate_id = m.mandate_id
GROUP BY ALL;

-- -----------------------------------------------------------------------------
-- Part 6. Row access policy and client-facing secure views (what each client sees and shares carry).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE TABLE CLIENT_ENTITLEMENTS (client_id VARCHAR, role_name VARCHAR, share_name VARCHAR) AS
SELECT client_id, 'ICR_CLIENT_' || client_id, 'ICR_' || client_id || '_SHARE' FROM CORE.CLIENTS;

-- The firm sees every client. A client preview role, or a consumer account reading through its
-- share, sees only its own rows.
CREATE ROW ACCESS POLICY IF NOT EXISTS OPS.CLIENT_ROWS AS (cid VARCHAR) RETURNS BOOLEAN ->
  IS_ROLE_IN_SESSION('ICR_FIRM_ROLE')
  OR EXISTS (SELECT 1 FROM OPS.CLIENT_ENTITLEMENTS e WHERE e.client_id = cid AND (e.role_name = CURRENT_ROLE() OR e.share_name = INVOKER_SHARE()));

USE SCHEMA CLIENT;
CREATE OR REPLACE SECURE VIEW CLIENT.MANDATES COMMENT = 'The client''s mandates, benchmark and latest market value'
  WITH ROW ACCESS POLICY OPS.CLIENT_ROWS ON (client_id) AS
SELECT m.client_id, c.client_name, m.mandate_id, m.mandate_name, m.strategy, b.benchmark_name, m.inception_date,
  v.market_value_usd, (SELECT perf_end FROM OPS.CONFIG) AS as_of_date
FROM CORE.MANDATES m JOIN CORE.CLIENTS c USING (client_id) JOIN CORE.BENCHMARKS b USING (benchmark_id)
JOIN REPORTING.RETURNS_DAILY v ON v.mandate_id = m.mandate_id AND v.cal_date = (SELECT perf_end FROM OPS.CONFIG);

CREATE OR REPLACE SECURE VIEW CLIENT.PERFORMANCE COMMENT = 'Period returns (1M, QTD, YTD) for portfolio and benchmark, as decimals'
  WITH ROW ACCESS POLICY OPS.CLIENT_ROWS ON (client_id) AS
SELECT client_id, mandate_id, period, sort_key, port_return, bench_return, port_return - bench_return AS excess_return
FROM REPORTING.PERIOD_RETURNS;

CREATE OR REPLACE SECURE VIEW CLIENT.MONTHLY_PERFORMANCE COMMENT = 'Monthly returns and month-end market value, 2026'
  WITH ROW ACCESS POLICY OPS.CLIENT_ROWS ON (client_id) AS
SELECT client_id, mandate_id, month, port_return, bench_return, port_return - bench_return AS excess_return, market_value_usd
FROM REPORTING.MONTHLY_RETURNS;

CREATE OR REPLACE SECURE VIEW CLIENT.DAILY_VALUES COMMENT = 'Daily returns and market value, 2026'
  WITH ROW ACCESS POLICY OPS.CLIENT_ROWS ON (client_id) AS
SELECT client_id, mandate_id, cal_date, port_return, bench_return, market_value_usd FROM REPORTING.RETURNS_DAILY;

CREATE OR REPLACE SECURE VIEW CLIENT.HOLDINGS COMMENT = 'Holdings at the latest quarter-end with portfolio and benchmark weights'
  WITH ROW ACCESS POLICY OPS.CLIENT_ROWS ON (client_id) AS
SELECT client_id, mandate_id, as_of_date, security_id, security_name, asset_class, sector, quantity, close_price,
  market_value_usd, port_weight, bench_weight FROM REPORTING.HOLDINGS_LATEST;

CREATE OR REPLACE SECURE VIEW CLIENT.SECTOR_ATTRIBUTION COMMENT = 'Quarter-to-date sector attribution: allocation and selection effects, as decimals'
  WITH ROW ACCESS POLICY OPS.CLIENT_ROWS ON (client_id) AS
SELECT client_id, mandate_id, sector, avg_port_weight, avg_bench_weight, allocation_effect, selection_effect,
  allocation_effect + selection_effect AS total_effect FROM REPORTING.SECTOR_ATTRIBUTION_QTD;

CREATE OR REPLACE SECURE VIEW CLIENT.POSITION_CONTRIBUTION COMMENT = 'Quarter-to-date contribution and active contribution to excess return per position'
  WITH ROW ACCESS POLICY OPS.CLIENT_ROWS ON (client_id) AS
SELECT client_id, mandate_id, security_id, security_name, sector, avg_port_weight, avg_bench_weight, security_return_qtd,
  contribution, active_contribution FROM REPORTING.POSITION_CONTRIBUTION_QTD;

CREATE OR REPLACE SECURE VIEW CLIENT.TRANSACTIONS COMMENT = 'Trades in 2026: quarterly rebalances and cash-flow trades'
  WITH ROW ACCESS POLICY OPS.CLIENT_ROWS ON (client_id) AS
SELECT t.client_id, t.mandate_id, t.transaction_id, t.trade_date, t.security_id, s.security_name, t.side, t.quantity, t.price, t.amount_usd, t.reason
FROM CORE.TRANSACTIONS t JOIN CORE.SECURITIES s USING (security_id);

CREATE OR REPLACE SECURE VIEW CLIENT.CASH_FLOWS COMMENT = 'External contributions and withdrawals'
  WITH ROW ACCESS POLICY OPS.CLIENT_ROWS ON (client_id) AS
SELECT m.client_id, f.mandate_id, f.flow_date, f.amount_usd, f.flow_type FROM CORE.CASH_FLOWS f JOIN CORE.MANDATES m USING (mandate_id);

CREATE OR REPLACE SECURE VIEW CLIENT.FEES COMMENT = 'Management fee invoices: AUM basis, schedule and billed fee'
  WITH ROW ACCESS POLICY OPS.CLIENT_ROWS ON (client_id) AS
SELECT client_id, mandate_id, invoice_id, quarter_label, invoice_date, aum_basis_usd, fee_schedule_id, billed_fee_usd
FROM CORE.FEE_INVOICES;

-- -----------------------------------------------------------------------------
-- Part 7. Semantic view and Cortex Agent for client questions (Cortex Analyst runs as the asking
-- role, so the row access policy limits every answer to that client's data).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE SEMANTIC VIEW OPS.CLIENT_REPORTING_SV
  TABLES (
    mandates AS CLIENT.MANDATES PRIMARY KEY (mandate_id) COMMENT = 'Mandates with strategy, benchmark and market value at 2026-09-30',
    perf AS CLIENT.PERFORMANCE PRIMARY KEY (mandate_id, period) COMMENT = 'Period returns; period is 1M (September 2026), QTD (Q3 2026) or YTD (2026)',
    monthly AS CLIENT.MONTHLY_PERFORMANCE PRIMARY KEY (mandate_id, month) COMMENT = 'Monthly returns in 2026',
    holdings AS CLIENT.HOLDINGS PRIMARY KEY (mandate_id, security_id) COMMENT = 'Holdings at 2026-09-30',
    contrib AS CLIENT.POSITION_CONTRIBUTION PRIMARY KEY (mandate_id, security_id) COMMENT = 'Q3 2026 contribution per position',
    attrib AS CLIENT.SECTOR_ATTRIBUTION PRIMARY KEY (mandate_id, sector) COMMENT = 'Q3 2026 sector attribution',
    fees AS CLIENT.FEES PRIMARY KEY (invoice_id) COMMENT = 'Quarterly management fee invoices'
  )
  RELATIONSHIPS (
    perf_m AS perf (mandate_id) REFERENCES mandates,
    monthly_m AS monthly (mandate_id) REFERENCES mandates,
    holdings_m AS holdings (mandate_id) REFERENCES mandates,
    contrib_m AS contrib (mandate_id) REFERENCES mandates,
    attrib_m AS attrib (mandate_id) REFERENCES mandates,
    fees_m AS fees (mandate_id) REFERENCES mandates
  )
  FACTS (
    perf.port_return AS port_return COMMENT = 'Portfolio return as a decimal (0.012 = 1.2%)',
    perf.bench_return AS bench_return COMMENT = 'Benchmark return as a decimal',
    perf.excess_return AS excess_return COMMENT = 'Portfolio minus benchmark return, as a decimal',
    monthly.monthly_port_return AS port_return,
    monthly.monthly_bench_return AS bench_return,
    holdings.holding_value_usd AS market_value_usd,
    holdings.port_weight AS port_weight COMMENT = 'Portfolio weight as a decimal',
    holdings.bench_weight AS bench_weight COMMENT = 'Benchmark weight as a decimal',
    contrib.security_return_qtd AS security_return_qtd,
    contrib.active_contribution AS active_contribution COMMENT = 'Contribution to excess return in Q3 2026, as a decimal',
    attrib.allocation_effect AS allocation_effect,
    attrib.selection_effect AS selection_effect,
    fees.billed_fee_usd AS billed_fee_usd,
    fees.aum_basis_usd AS aum_basis_usd,
    mandates.mandate_value_usd AS market_value_usd
  )
  DIMENSIONS (
    mandates.client_name AS client_name,
    mandates.mandate_id AS mandate_id,
    mandates.mandate_name AS mandate_name WITH SYNONYMS = ('portfolio', 'account'),
    mandates.strategy AS strategy,
    mandates.benchmark_name AS benchmark_name WITH SYNONYMS = ('index'),
    perf.period AS period COMMENT = '1M, QTD or YTD',
    monthly.month AS month,
    holdings.security_name AS security_name WITH SYNONYMS = ('holding', 'position', 'issuer'),
    holdings.sector AS sector,
    holdings.asset_class AS asset_class,
    contrib.contrib_security_name AS security_name,
    attrib.attribution_sector AS sector,
    fees.fee_quarter AS quarter_label COMMENT = 'Q1 2026, Q2 2026 or Q3 2026'
  )
  METRICS (
    holdings.total_value_usd AS SUM(holdings.holding_value_usd) COMMENT = 'Total market value of holdings, USD',
    fees.total_fees_usd AS SUM(fees.billed_fee_usd) COMMENT = 'Total billed management fees, USD'
  )
  COMMENT = 'Client reporting data at 2026-09-30 (synthetic). Returns are decimals.';

CREATE OR REPLACE AGENT OPS.CLIENT_AGENT
  COMMENT = 'Answers an institutional client''s questions about its own mandates (synthetic)'
  PROFILE = '{"display_name": "Client reporting assistant"}'
  FROM SPECIFICATION
  $$
  models:
    orchestration: auto
  orchestration:
    budget: { seconds: 60, tokens: 12000 }
  instructions:
    system: >
      You answer an institutional client's questions about its own investment mandates managed by Fernhollow
      Asset Management, a fictional firm with synthetic data. Performance runs through 2026-09-30; Q3 2026 is the
      latest quarter. Use only data returned by your tool. Returns and weights are stored as decimals; show them
      as percentages with two decimals (0.0123 = 1.23%).
    orchestration: >
      Use the ClientData tool for every question. One tool call when possible.
    response: >
      Answer in two or three sentences, number first. Do not give investment advice or forecasts.
  tools:
    - tool_spec: { type: "cortex_analyst_text_to_sql", name: "ClientData", description: "The client's mandates, period and monthly returns, holdings, Q3 attribution and fees." }
  tool_resources:
    ClientData: { semantic_view: "INSTITUTIONAL_REPORTING_DEMO.OPS.CLIENT_REPORTING_SV", execution_environment: { type: "warehouse", warehouse: "ICR_WH" } }
  $$;

-- -----------------------------------------------------------------------------
-- Part 8. One share per client, and a preview role with exactly the share's grants.
-- -----------------------------------------------------------------------------
EXECUTE IMMEDIATE $$
DECLARE
  views ARRAY := ARRAY_CONSTRUCT('MANDATES', 'PERFORMANCE', 'MONTHLY_PERFORMANCE', 'DAILY_VALUES', 'HOLDINGS',
    'SECTOR_ATTRIBUTION', 'POSITION_CONTRIBUTION', 'TRANSACTIONS', 'CASH_FLOWS', 'FEES');
  cid VARCHAR;
  share VARCHAR;
  role VARCHAR;
  v VARCHAR;
BEGIN
  FOR i IN 1 TO 6 DO
    cid := 'C0' || i::VARCHAR;
    share := 'ICR_' || cid || '_SHARE';
    role := 'ICR_CLIENT_' || cid;
    EXECUTE IMMEDIATE 'CREATE SHARE IF NOT EXISTS ' || share || ' COMMENT = ''Institutional Client Reporting example: data delivery for client ' || cid || '''';
    EXECUTE IMMEDIATE 'GRANT USAGE ON DATABASE INSTITUTIONAL_REPORTING_DEMO TO SHARE ' || share;
    EXECUTE IMMEDIATE 'GRANT USAGE ON SCHEMA INSTITUTIONAL_REPORTING_DEMO.CLIENT TO SHARE ' || share;
    EXECUTE IMMEDIATE 'GRANT USAGE ON DATABASE INSTITUTIONAL_REPORTING_DEMO TO ROLE ' || role;
    EXECUTE IMMEDIATE 'GRANT USAGE ON SCHEMA INSTITUTIONAL_REPORTING_DEMO.CLIENT TO ROLE ' || role;
    FOR j IN 0 TO ARRAY_SIZE(views) - 1 DO
      v := views[j];
      EXECUTE IMMEDIATE 'GRANT SELECT ON VIEW INSTITUTIONAL_REPORTING_DEMO.CLIENT.' || v || ' TO SHARE ' || share;
      EXECUTE IMMEDIATE 'GRANT SELECT ON VIEW INSTITUTIONAL_REPORTING_DEMO.CLIENT.' || v || ' TO ROLE ' || role;
    END FOR;
    -- Beyond the share: compute and the question-answering agent for the in-account preview.
    EXECUTE IMMEDIATE 'GRANT USAGE ON WAREHOUSE ICR_WH TO ROLE ' || role;
    EXECUTE IMMEDIATE 'GRANT USAGE ON SCHEMA INSTITUTIONAL_REPORTING_DEMO.OPS TO ROLE ' || role;
    EXECUTE IMMEDIATE 'GRANT SELECT ON SEMANTIC VIEW INSTITUTIONAL_REPORTING_DEMO.OPS.CLIENT_REPORTING_SV TO ROLE ' || role;
    EXECUTE IMMEDIATE 'GRANT USAGE ON AGENT INSTITUTIONAL_REPORTING_DEMO.OPS.CLIENT_AGENT TO ROLE ' || role;
  END FOR;
  RETURN 'shares and client roles ready';
END;
$$;

-- Quick checks: the firm sees 6 clients; a client role sees only itself.
SELECT 'firm' AS viewer, COUNT(DISTINCT client_id) AS clients_visible FROM CLIENT.MANDATES;
USE ROLE ICR_CLIENT_C02;
SELECT 'ICR_CLIENT_C02' AS viewer, COUNT(DISTINCT client_id) AS clients_visible FROM INSTITUTIONAL_REPORTING_DEMO.CLIENT.MANDATES;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
