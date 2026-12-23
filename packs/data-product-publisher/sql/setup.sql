-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"data-product-publisher","version":"2026-12","event":"setup","script":"sql/setup.sql"}';
-- [/snow-packs:tracking]
-- =============================================================================
-- Data Product Publisher: Snowflake setup
-- Synthetic data only. "Northwind Data" (the provider), every issuer and every consumer
-- firm are fictional. Illustrative logic; not investment, pricing or legal advice.
--
-- Run top to bottom in a Snowsight SQL worksheet as ACCOUNTADMIN (about 2 minutes on an
-- XSMALL warehouse). Requirements (see README): Enterprise Edition or higher for Dynamic
-- Data Masking, and Cortex AI (AI_COMPLETE, Cortex Analyst, Cortex Agents) in your region
-- or with cross-region inference enabled.
--
-- What it builds: a provider dataset (schema SOURCE), the data product (schema PRODUCT:
-- secure views, masking policies, a semantic view) packaged in three tiers with database
-- roles, one real share per tier, and the operations schema (OPS: consumers, entitlements,
-- simulated listing usage, signal views, a Cortex Agent and listing drafts).
--
-- About consumers: a share can't be mounted in the account that created it ("self-sharing"),
-- so the three shares have no consumer accounts. To preview the product as a consumer, the
-- script creates three account roles, each granted exactly one tier's database role, the
-- same thing a consumer account receives when it mounts that tier's share.
--
-- Creates (and sql/cleanup.sql drops):
--   roles        DPP_DEMO_ROLE (owner, what the app uses)
--                DPP_BASIC_CONSUMER, DPP_STANDARD_CONSUMER, DPP_PREMIUM_CONSUMER (preview roles)
--   warehouse    DPP_WH (XSMALL, AUTO_SUSPEND = 60)
--   database     DATA_PRODUCT_DEMO (schemas SOURCE, PRODUCT, OPS; database roles
--                BASIC_TIER, STANDARD_TIER, PREMIUM_TIER)
--   shares       DPP_BASIC_SHARE, DPP_STANDARD_SHARE, DPP_PREMIUM_SHARE (no consumer accounts)
-- It changes nothing that already exists.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Part 1. Account-level objects (ACCOUNTADMIN)
-- -----------------------------------------------------------------------------
USE ROLE ACCOUNTADMIN;

CREATE ROLE IF NOT EXISTS DPP_DEMO_ROLE         COMMENT = 'Data Product Publisher example: provider team, owns every object';
CREATE ROLE IF NOT EXISTS DPP_BASIC_CONSUMER    COMMENT = 'Data Product Publisher example: previews the product as a Basic-tier consumer';
CREATE ROLE IF NOT EXISTS DPP_STANDARD_CONSUMER COMMENT = 'Data Product Publisher example: previews the product as a Standard-tier consumer';
CREATE ROLE IF NOT EXISTS DPP_PREMIUM_CONSUMER  COMMENT = 'Data Product Publisher example: previews the product as a Premium-tier consumer';
GRANT ROLE DPP_DEMO_ROLE TO ROLE SYSADMIN;
SET my_user = CURRENT_USER();
GRANT ROLE DPP_DEMO_ROLE         TO USER IDENTIFIER($my_user);
GRANT ROLE DPP_BASIC_CONSUMER    TO USER IDENTIFIER($my_user);
GRANT ROLE DPP_STANDARD_CONSUMER TO USER IDENTIFIER($my_user);
GRANT ROLE DPP_PREMIUM_CONSUMER  TO USER IDENTIFIER($my_user);

CREATE WAREHOUSE IF NOT EXISTS DPP_WH
  WAREHOUSE_SIZE = XSMALL AUTO_SUSPEND = 60 AUTO_RESUME = TRUE INITIALLY_SUSPENDED = TRUE
  COMMENT = 'Data Product Publisher example [snow-packs:data-product-publisher@2026-12]';
GRANT OWNERSHIP ON WAREHOUSE DPP_WH TO ROLE DPP_DEMO_ROLE;

CREATE DATABASE IF NOT EXISTS DATA_PRODUCT_DEMO COMMENT = 'Data Product Publisher example: fictional provider Northwind Data (synthetic) [snow-packs:data-product-publisher@2026-12]';
GRANT OWNERSHIP ON DATABASE DATA_PRODUCT_DEMO TO ROLE DPP_DEMO_ROLE;

-- The provider team creates and manages its own shares.
GRANT CREATE SHARE ON ACCOUNT TO ROLE DPP_DEMO_ROLE;
GRANT DATABASE ROLE SNOWFLAKE.CORTEX_USER TO ROLE DPP_DEMO_ROLE;
GRANT DATABASE ROLE SNOWFLAKE.CORTEX_USER TO ROLE DPP_BASIC_CONSUMER;
GRANT DATABASE ROLE SNOWFLAKE.CORTEX_USER TO ROLE DPP_STANDARD_CONSUMER;
GRANT DATABASE ROLE SNOWFLAKE.CORTEX_USER TO ROLE DPP_PREMIUM_CONSUMER;

-- -----------------------------------------------------------------------------
-- Part 2. Provider dataset (DPP_DEMO_ROLE). Deterministic: every value comes from HASH of
-- fixed keys, so every run produces the same numbers.
-- -----------------------------------------------------------------------------
USE ROLE DPP_DEMO_ROLE;
USE WAREHOUSE DPP_WH;
GRANT USAGE ON WAREHOUSE DPP_WH TO ROLE DPP_BASIC_CONSUMER;
GRANT USAGE ON WAREHOUSE DPP_WH TO ROLE DPP_STANDARD_CONSUMER;
GRANT USAGE ON WAREHOUSE DPP_WH TO ROLE DPP_PREMIUM_CONSUMER;
USE DATABASE DATA_PRODUCT_DEMO;
CREATE SCHEMA IF NOT EXISTS SOURCE  COMMENT = 'Northwind Data internal tables (never shared directly) [snow-packs:data-product-publisher@2026-12]';
CREATE SCHEMA IF NOT EXISTS PRODUCT COMMENT = 'The data product: secure views, policies and semantic view that the shares carry [snow-packs:data-product-publisher@2026-12]';
CREATE SCHEMA IF NOT EXISTS OPS     COMMENT = 'Provider operations: catalog metadata, consumers, entitlements, usage, listing drafts [snow-packs:data-product-publisher@2026-12]';
USE SCHEMA SOURCE;

-- A deterministic number in [0, 1) from any key.
CREATE OR REPLACE FUNCTION OPS.U(k VARCHAR) RETURNS FLOAT
  AS $$ ((ABS(HASH(k)) % 100000) / 100000.0)::FLOAT $$;

CREATE OR REPLACE TABLE OPS.CONFIG (as_of_date DATE, provider_name VARCHAR, product_name VARCHAR)
  COMMENT = 'Frozen business clock so Sample and Live show the same dates';
INSERT INTO OPS.CONFIG VALUES ('2026-11-27', 'Northwind Data', 'Northwind Issuer Intelligence');

CREATE OR REPLACE TABLE COMPANY_REFERENCE (
  issuer_id VARCHAR, issuer_name VARCHAR, ticker VARCHAR, sector VARCHAR,
  country VARCHAR, region VARCHAR, market_cap_band VARCHAR
) COMMENT = 'Issuer master (40 fictional issuers)';
INSERT INTO COMPANY_REFERENCE
SELECT 'NW' || LPAD(n::VARCHAR, 4, '0'), stem || ' ' || suffix, UPPER(LEFT(stem, 4)), sector, country, region,
       CASE WHEN OPS.U('cap' || n) < 0.25 THEN 'Large' WHEN OPS.U('cap' || n) < 0.7 THEN 'Mid' ELSE 'Small' END
FROM (SELECT column1 AS n, column2 AS stem, column3 AS suffix, column4 AS sector, column5 AS country, column6 AS region FROM VALUES
  (1,'Arvelt','Systems','Technology','US','North America'),     (2,'Brisvane','Bancorp','Financials','US','North America'),
  (3,'Corvanti','Therapeutics','Health Care','US','North America'),(4,'Dolmera','Energy','Energy','CA','North America'),
  (5,'Estrivo','Industrial','Industrials','US','North America'), (6,'Faldane','Retail','Consumer','US','North America'),
  (7,'Gorvista','Power','Utilities','CA','North America'),       (8,'Halvex','Materials','Materials','US','North America'),
  (9,'Iskarel','Networks','Technology','US','North America'),    (10,'Jentro','Financial','Financials','CA','North America'),
  (11,'Kolvane','Biosciences','Health Care','US','North America'),(12,'Lumbrak','Resources','Energy','US','North America'),
  (13,'Marvento','Logistics','Industrials','US','North America'),(14,'Nolvari','Brands','Consumer','US','North America'),
  (15,'Oskerra','Software','Technology','GB','EMEA'),            (16,'Pelvanto','Bank','Financials','DE','EMEA'),
  (17,'Quorvik','Pharma','Health Care','NL','EMEA'),             (18,'Rastelle','Petroleum','Energy','GB','EMEA'),
  (19,'Selvarn','Engineering','Industrials','DE','EMEA'),        (20,'Tolmira','Foods','Consumer','FR','EMEA'),
  (21,'Ulvenor','Utilities','Utilities','FR','EMEA'),            (22,'Varkesh','Chemicals','Materials','DE','EMEA'),
  (23,'Wendrix','Digital','Technology','NL','EMEA'),             (24,'Xalvero','Assurance','Financials','FR','EMEA'),
  (25,'Yorvane','Medical','Health Care','GB','EMEA'),            (26,'Zelmora','Renewables','Energy','DE','EMEA'),
  (27,'Ambrixa','Electronics','Technology','JP','APAC'),         (28,'Belvarn','Holdings','Financials','SG','APAC'),
  (29,'Cindrel','Health','Health Care','JP','APAC'),             (30,'Davento','Mining','Materials','AU','APAC'),
  (31,'Elvaris','Motors','Industrials','JP','APAC'),             (32,'Ferrazo','Consumer','Consumer','AU','APAC'),
  (33,'Gelvane','Grid','Utilities','AU','APAC'),                 (34,'Hostrel','Semiconductor','Technology','SG','APAC'),
  (35,'Imbrava','Capital','Financials','AU','APAC'),             (36,'Jalvorn','Shipping','Industrials','SG','APAC'),
  (37,'Kestrava','Gas','Energy','AU','APAC'),                    (38,'Lorvane','Steel','Materials','JP','APAC'),
  (39,'Mistrel','Telecom','Technology','JP','APAC'),             (40,'Norvelle','Insurance','Financials','SG','APAC'));

-- Two years of weekday closes as a seeded random walk.
CREATE OR REPLACE TABLE DAILY_PRICES COMMENT = 'Daily close, volume and VWAP per issuer (weekdays, two years)' AS
WITH days AS (
  SELECT DATEADD(day, SEQ4(), '2024-11-28'::DATE) AS d FROM TABLE(GENERATOR(ROWCOUNT => 731))
), w AS (
  SELECT c.issuer_id, d.d AS trade_date,
         20 + OPS.U('p0' || c.issuer_id) * 180 AS p0,
         (OPS.U('r' || c.issuer_id || d.d) - 0.5) * 0.034 + 0.0003 AS ret
  FROM COMPANY_REFERENCE c CROSS JOIN days d
  WHERE DAYOFWEEKISO(d.d) <= 5 AND d.d <= '2026-11-27'
)
SELECT issuer_id, trade_date,
       ROUND(p0 * EXP(SUM(ret) OVER (PARTITION BY issuer_id ORDER BY trade_date)), 2)::NUMBER(12,2) AS close_px,
       (150000 + FLOOR(OPS.U('v' || issuer_id || trade_date) * 2400000))::NUMBER(12,0) AS volume,
       ROUND(p0 * EXP(SUM(ret) OVER (PARTITION BY issuer_id ORDER BY trade_date)) * (1 + (OPS.U('vw' || issuer_id || trade_date) - 0.5) * 0.006), 2)::NUMBER(12,2) AS vwap
FROM w;

CREATE OR REPLACE TABLE FUNDAMENTALS_QUARTERLY COMMENT = 'Quarterly fundamentals per issuer, USD millions (12 quarters)' AS
WITH q AS (
  SELECT SEQ4() AS i, LAST_DAY(DATEADD(quarter, SEQ4(), '2023-10-01'::DATE), 'quarter') AS period_end FROM TABLE(GENERATOR(ROWCOUNT => 12))
), b AS (
  SELECT c.issuer_id, q.i, q.period_end,
         (200 + OPS.U('rev' || c.issuer_id) * 4800) * POWER(1 + 0.005 + OPS.U('g' || c.issuer_id) * 0.02, q.i) * (0.96 + OPS.U('n' || c.issuer_id || q.i) * 0.08) AS rev,
         0.10 + OPS.U('m' || c.issuer_id) * 0.25 + (OPS.U('mq' || c.issuer_id || q.i) - 0.5) * 0.02 AS margin,
         50 + OPS.U('sh' || c.issuer_id) * 450 AS shares_m,
         OPS.U('lev' || c.issuer_id) * 3 AS leverage
  FROM COMPANY_REFERENCE c CROSS JOIN q
)
SELECT issuer_id, YEAR(period_end) || '-Q' || QUARTER(period_end) AS fiscal_quarter, period_end,
       ROUND(rev, 1)::NUMBER(12,1) AS revenue_musd,
       ROUND(rev * margin, 1)::NUMBER(12,1) AS ebitda_musd,
       -- Net income (Basic) gets its own per-quarter conversion rate, so masked EBITDA and EPS
       -- (Standard) can't be rebuilt from it.
       ROUND(rev * margin * (0.42 + OPS.U('ni' || issuer_id || i) * 0.26), 1)::NUMBER(12,1) AS net_income_musd,
       ROUND(rev * margin * (0.42 + OPS.U('ep' || issuer_id || i) * 0.26) / shares_m, 2)::NUMBER(12,2) AS eps,
       ROUND(rev * margin * 4 * leverage, 1)::NUMBER(12,1) AS net_debt_musd,
       ROUND(rev * margin * (1.02 + OPS.U('adj' || issuer_id || i) * 0.06), 1)::NUMBER(12,1) AS adj_ebitda_musd
FROM b;

CREATE OR REPLACE TABLE ESG_SCORES COMMENT = 'Monthly ESG scores per issuer (24 months)' AS
WITH m AS (
  SELECT SEQ4() AS i, DATEADD(month, SEQ4(), '2024-12-01'::DATE) AS as_of_month FROM TABLE(GENERATOR(ROWCOUNT => 24))
), b AS (
  SELECT c.issuer_id, c.sector, m.i, m.as_of_month,
         35 + OPS.U('esg' || c.issuer_id) * 50 + m.i * (OPS.U('tr' || c.issuer_id) - 0.4) * 0.6 AS base
  FROM COMPANY_REFERENCE c CROSS JOIN m
)
SELECT issuer_id, as_of_month,
       ROUND(base, 1)::NUMBER(5,1) AS esg_score,
       ROUND(LEAST(100, base + (OPS.U('e' || issuer_id || i) - 0.5) * 16 - IFF(sector IN ('Energy', 'Materials'), 8, 0)), 1)::NUMBER(5,1) AS env_score,
       ROUND(LEAST(100, base + (OPS.U('s' || issuer_id || i) - 0.5) * 12), 1)::NUMBER(5,1) AS social_score,
       ROUND(LEAST(100, base + (OPS.U('gv' || issuer_id || i) - 0.5) * 10), 1)::NUMBER(5,1) AS gov_score,
       ROUND(CASE sector WHEN 'Energy' THEN 420 WHEN 'Materials' THEN 360 WHEN 'Utilities' THEN 510 WHEN 'Industrials' THEN 140 ELSE 35 END
             * (0.6 + OPS.U('ci' || issuer_id) * 0.8) * (1 - i * 0.004), 1)::NUMBER(8,1) AS carbon_intensity,
       (OPS.U('cf' || issuer_id || i) < 0.03) AS controversy_flag
FROM b;

CREATE OR REPLACE TABLE CREDIT_EVENTS COMMENT = 'Rating actions and covenant events per issuer' AS
SELECT 'CE' || LPAD(SEQ4()::VARCHAR, 4, '0') AS event_id,
       'NW' || LPAD((1 + FLOOR(OPS.U('ci' || SEQ4()) * 40))::VARCHAR, 4, '0') AS issuer_id,
       DATEADD(day, -FLOOR(OPS.U('cd' || SEQ4()) * 700), '2026-11-27'::DATE) AS event_date,
       DECODE(FLOOR(OPS.U('ct' || SEQ4()) * 4), 0, 'Downgrade', 1, 'Upgrade', 2, 'Outlook change', 'Covenant waiver') AS event_type,
       DECODE(FLOOR(OPS.U('cs' || SEQ4()) * 3), 0, 'Low', 1, 'Medium', 'High') AS severity
FROM TABLE(GENERATOR(ROWCOUNT => 36));

-- -----------------------------------------------------------------------------
-- Part 3. Package the product: tiers, secure views, masking, semantic view
-- -----------------------------------------------------------------------------
-- Catalog metadata: each table and column, the lowest tier that sees it, and its meaning.
CREATE OR REPLACE TABLE OPS.PRODUCT_TABLES (
  position INT, table_name VARCHAR, display_name VARCHAR, min_tier VARCHAR, refresh_cadence VARCHAR, grain VARCHAR, description VARCHAR
) COMMENT = 'Product catalog: one row per shared table';
INSERT INTO OPS.PRODUCT_TABLES VALUES
  (1, 'COMPANY_REFERENCE', 'Company reference', 'Basic', 'Weekly', 'One row per issuer', 'Issuer master: name, ticker, sector, country, region and market-cap band.'),
  (2, 'DAILY_PRICES', 'Daily prices', 'Basic', 'Daily', 'Issuer and trade date', 'Weekday close, volume and VWAP. Basic sees the last 90 days; Standard and Premium see two years.'),
  (3, 'FUNDAMENTALS_QUARTERLY', 'Quarterly fundamentals', 'Basic', 'Quarterly', 'Issuer and fiscal quarter', 'Revenue, EBITDA, net income, EPS, net debt and analyst-adjusted EBITDA, USD millions.'),
  (4, 'ESG_SCORES', 'ESG scores', 'Basic', 'Monthly', 'Issuer and month', 'Overall ESG score with pillar scores, carbon intensity and a controversy flag.'),
  (5, 'CREDIT_EVENTS', 'Credit events', 'Premium', 'Daily', 'One row per event', 'Rating actions, outlook changes and covenant waivers.');

CREATE OR REPLACE TABLE OPS.PRODUCT_COLUMNS (
  position INT, table_name VARCHAR, column_name VARCHAR, data_type VARCHAR, min_tier VARCHAR, description VARCHAR
) COMMENT = 'Product catalog: one row per shared column with the lowest tier that sees it unmasked';
INSERT INTO OPS.PRODUCT_COLUMNS VALUES
  (1,'COMPANY_REFERENCE','ISSUER_ID','VARCHAR','Basic','Northwind issuer identifier'),
  (2,'COMPANY_REFERENCE','ISSUER_NAME','VARCHAR','Basic','Issuer legal name'),
  (3,'COMPANY_REFERENCE','TICKER','VARCHAR','Basic','Primary listing ticker'),
  (4,'COMPANY_REFERENCE','SECTOR','VARCHAR','Basic','Sector (8 sectors)'),
  (5,'COMPANY_REFERENCE','COUNTRY','VARCHAR','Basic','Country of incorporation, ISO alpha-2'),
  (6,'COMPANY_REFERENCE','REGION','VARCHAR','Basic','North America, EMEA or APAC'),
  (7,'COMPANY_REFERENCE','MARKET_CAP_BAND','VARCHAR','Basic','Large, Mid or Small'),
  (8,'DAILY_PRICES','ISSUER_ID','VARCHAR','Basic','Northwind issuer identifier'),
  (9,'DAILY_PRICES','TRADE_DATE','DATE','Basic','Trade date (weekdays)'),
  (10,'DAILY_PRICES','CLOSE_PX','NUMBER','Basic','Closing price, local currency'),
  (11,'DAILY_PRICES','VOLUME','NUMBER','Basic','Shares traded'),
  (12,'DAILY_PRICES','VWAP','NUMBER','Premium','Volume-weighted average price'),
  (13,'FUNDAMENTALS_QUARTERLY','ISSUER_ID','VARCHAR','Basic','Northwind issuer identifier'),
  (14,'FUNDAMENTALS_QUARTERLY','FISCAL_QUARTER','VARCHAR','Basic','Fiscal quarter, e.g. 2026-Q3'),
  (15,'FUNDAMENTALS_QUARTERLY','PERIOD_END','DATE','Basic','Quarter end date'),
  (16,'FUNDAMENTALS_QUARTERLY','REVENUE_MUSD','NUMBER','Basic','Revenue, USD millions'),
  (17,'FUNDAMENTALS_QUARTERLY','NET_INCOME_MUSD','NUMBER','Basic','Net income, USD millions'),
  (18,'FUNDAMENTALS_QUARTERLY','EBITDA_MUSD','NUMBER','Standard','EBITDA as reported, USD millions'),
  (19,'FUNDAMENTALS_QUARTERLY','EPS','NUMBER','Standard','Earnings per share'),
  (20,'FUNDAMENTALS_QUARTERLY','NET_DEBT_MUSD','NUMBER','Standard','Net debt, USD millions'),
  (21,'FUNDAMENTALS_QUARTERLY','ADJ_EBITDA_MUSD','NUMBER','Premium','Analyst-adjusted EBITDA, USD millions'),
  (22,'ESG_SCORES','ISSUER_ID','VARCHAR','Basic','Northwind issuer identifier'),
  (23,'ESG_SCORES','AS_OF_MONTH','DATE','Basic','Score month'),
  (24,'ESG_SCORES','ESG_SCORE','NUMBER','Basic','Overall ESG score, 0-100, higher is better'),
  (25,'ESG_SCORES','ENV_SCORE','NUMBER','Standard','Environmental pillar score, 0-100'),
  (26,'ESG_SCORES','SOCIAL_SCORE','NUMBER','Standard','Social pillar score, 0-100'),
  (27,'ESG_SCORES','GOV_SCORE','NUMBER','Standard','Governance pillar score, 0-100'),
  (28,'ESG_SCORES','CARBON_INTENSITY','NUMBER','Premium','Tonnes CO2e per USD million revenue'),
  (29,'ESG_SCORES','CONTROVERSY_FLAG','BOOLEAN','Premium','True when a material controversy is open that month'),
  (30,'CREDIT_EVENTS','EVENT_ID','VARCHAR','Premium','Event identifier'),
  (31,'CREDIT_EVENTS','ISSUER_ID','VARCHAR','Premium','Northwind issuer identifier'),
  (32,'CREDIT_EVENTS','EVENT_DATE','DATE','Premium','Event date'),
  (33,'CREDIT_EVENTS','EVENT_TYPE','VARCHAR','Premium','Downgrade, Upgrade, Outlook change or Covenant waiver'),
  (34,'CREDIT_EVENTS','SEVERITY','VARCHAR','Premium','Low, Medium or High');

CREATE OR REPLACE TABLE OPS.TIERS (tier VARCHAR, tier_rank INT, database_role VARCHAR, share_name VARCHAR, list_price_usd NUMBER(12,0), description VARCHAR)
  COMMENT = 'Product tiers. List prices are synthetic and only used to size upsell and renewal exposure';
INSERT INTO OPS.TIERS VALUES
  ('Basic', 1, 'BASIC_TIER', 'DPP_BASIC_SHARE', 48000, 'Reference data, 90 days of prices, headline fundamentals and the overall ESG score'),
  ('Standard', 2, 'STANDARD_TIER', 'DPP_STANDARD_SHARE', 120000, 'Adds two years of prices, full reported fundamentals and ESG pillar scores'),
  ('Premium', 3, 'PREMIUM_TIER', 'DPP_PREMIUM_SHARE', 275000, 'Adds VWAP, analyst-adjusted EBITDA, carbon intensity, controversy flags and credit events');

-- One database role per tier. Each share carries exactly one of them; a consumer account that
-- mounts the share gets that role, and the policies below test for it.
CREATE DATABASE ROLE IF NOT EXISTS BASIC_TIER    COMMENT = 'Basic tier of Northwind Issuer Intelligence';
CREATE DATABASE ROLE IF NOT EXISTS STANDARD_TIER COMMENT = 'Standard tier of Northwind Issuer Intelligence';
CREATE DATABASE ROLE IF NOT EXISTS PREMIUM_TIER  COMMENT = 'Premium tier of Northwind Issuer Intelligence';

-- Column masking by tier. IS_DATABASE_ROLE_IN_SESSION is evaluated against the database that
-- holds the protected view, so it works the same for a mounted share and for the preview roles.
CREATE MASKING POLICY IF NOT EXISTS PRODUCT.STANDARD_UP_NUM AS (v NUMBER(12,2)) RETURNS NUMBER(12,2) ->
  CASE WHEN IS_DATABASE_ROLE_IN_SESSION('STANDARD_TIER') OR IS_DATABASE_ROLE_IN_SESSION('PREMIUM_TIER') THEN v ELSE NULL END
  COMMENT = 'Visible to Standard and Premium tiers; NULL for Basic';
CREATE MASKING POLICY IF NOT EXISTS PRODUCT.PREMIUM_ONLY_NUM AS (v NUMBER(12,2)) RETURNS NUMBER(12,2) ->
  CASE WHEN IS_DATABASE_ROLE_IN_SESSION('PREMIUM_TIER') THEN v ELSE NULL END
  COMMENT = 'Visible to the Premium tier only';
CREATE MASKING POLICY IF NOT EXISTS PRODUCT.PREMIUM_ONLY_BOOL AS (v BOOLEAN) RETURNS BOOLEAN ->
  CASE WHEN IS_DATABASE_ROLE_IN_SESSION('PREMIUM_TIER') THEN v ELSE NULL END
  COMMENT = 'Visible to the Premium tier only';

-- Secure views: the only objects consumers see. Rows are tiered in the view (Basic gets 90
-- days of prices); columns are tiered by the masking policies.
CREATE OR REPLACE SECURE VIEW PRODUCT.COMPANY_REFERENCE COMMENT = 'Issuer master (all tiers)' AS
  SELECT issuer_id, issuer_name, ticker, sector, country, region, market_cap_band FROM SOURCE.COMPANY_REFERENCE;

CREATE OR REPLACE SECURE VIEW PRODUCT.DAILY_PRICES COMMENT = 'Daily prices: Basic sees 90 days, Standard and Premium two years; VWAP is Premium' AS
  SELECT issuer_id, trade_date, close_px::NUMBER(12,2) AS close_px, volume, vwap::NUMBER(12,2) AS vwap
  FROM SOURCE.DAILY_PRICES
  WHERE IS_DATABASE_ROLE_IN_SESSION('STANDARD_TIER') OR IS_DATABASE_ROLE_IN_SESSION('PREMIUM_TIER')
     OR trade_date > DATEADD(day, -90, '2026-11-27'::DATE);

CREATE OR REPLACE SECURE VIEW PRODUCT.FUNDAMENTALS_QUARTERLY COMMENT = 'Quarterly fundamentals, USD millions (all tiers; some columns masked by tier)' AS
  SELECT issuer_id, fiscal_quarter, period_end,
         revenue_musd::NUMBER(12,2) AS revenue_musd, net_income_musd::NUMBER(12,2) AS net_income_musd,
         ebitda_musd::NUMBER(12,2) AS ebitda_musd, eps::NUMBER(12,2) AS eps, net_debt_musd::NUMBER(12,2) AS net_debt_musd,
         adj_ebitda_musd::NUMBER(12,2) AS adj_ebitda_musd
  FROM SOURCE.FUNDAMENTALS_QUARTERLY;

CREATE OR REPLACE SECURE VIEW PRODUCT.ESG_SCORES COMMENT = 'Monthly ESG scores (all tiers; pillars Standard+, carbon and controversy Premium)' AS
  SELECT issuer_id, as_of_month, esg_score::NUMBER(12,2) AS esg_score,
         env_score::NUMBER(12,2) AS env_score, social_score::NUMBER(12,2) AS social_score, gov_score::NUMBER(12,2) AS gov_score,
         carbon_intensity::NUMBER(12,2) AS carbon_intensity, controversy_flag
  FROM SOURCE.ESG_SCORES;

CREATE OR REPLACE SECURE VIEW PRODUCT.CREDIT_EVENTS COMMENT = 'Credit events (Premium only)' AS
  SELECT event_id, issuer_id, event_date, event_type, severity FROM SOURCE.CREDIT_EVENTS;

ALTER VIEW PRODUCT.DAILY_PRICES MODIFY COLUMN vwap SET MASKING POLICY PRODUCT.PREMIUM_ONLY_NUM;
ALTER VIEW PRODUCT.FUNDAMENTALS_QUARTERLY MODIFY COLUMN ebitda_musd SET MASKING POLICY PRODUCT.STANDARD_UP_NUM;
ALTER VIEW PRODUCT.FUNDAMENTALS_QUARTERLY MODIFY COLUMN eps SET MASKING POLICY PRODUCT.STANDARD_UP_NUM;
ALTER VIEW PRODUCT.FUNDAMENTALS_QUARTERLY MODIFY COLUMN net_debt_musd SET MASKING POLICY PRODUCT.STANDARD_UP_NUM;
ALTER VIEW PRODUCT.FUNDAMENTALS_QUARTERLY MODIFY COLUMN adj_ebitda_musd SET MASKING POLICY PRODUCT.PREMIUM_ONLY_NUM;
ALTER VIEW PRODUCT.ESG_SCORES MODIFY COLUMN env_score SET MASKING POLICY PRODUCT.STANDARD_UP_NUM;
ALTER VIEW PRODUCT.ESG_SCORES MODIFY COLUMN social_score SET MASKING POLICY PRODUCT.STANDARD_UP_NUM;
ALTER VIEW PRODUCT.ESG_SCORES MODIFY COLUMN gov_score SET MASKING POLICY PRODUCT.STANDARD_UP_NUM;
ALTER VIEW PRODUCT.ESG_SCORES MODIFY COLUMN carbon_intensity SET MASKING POLICY PRODUCT.PREMIUM_ONLY_NUM;
ALTER VIEW PRODUCT.ESG_SCORES MODIFY COLUMN controversy_flag SET MASKING POLICY PRODUCT.PREMIUM_ONLY_BOOL;

-- Semantic view shipped with the product, so consumers can ask questions in plain English
-- with Cortex Analyst. It sits on the secure views, so tier rules apply to every answer.
CREATE OR REPLACE SEMANTIC VIEW PRODUCT.ISSUER_INTELLIGENCE_SV
  TABLES (
    co AS PRODUCT.COMPANY_REFERENCE PRIMARY KEY (issuer_id) COMMENT = 'Issuer master: name, ticker, sector, country, region',
    px AS PRODUCT.DAILY_PRICES PRIMARY KEY (issuer_id, trade_date) COMMENT = 'Daily close, volume and VWAP',
    fq AS PRODUCT.FUNDAMENTALS_QUARTERLY PRIMARY KEY (issuer_id, fiscal_quarter) COMMENT = 'Quarterly fundamentals in USD millions',
    esg AS PRODUCT.ESG_SCORES PRIMARY KEY (issuer_id, as_of_month) COMMENT = 'Monthly ESG scores; the latest month is 2026-11-01'
  )
  RELATIONSHIPS (
    px_to_co AS px (issuer_id) REFERENCES co,
    fq_to_co AS fq (issuer_id) REFERENCES co,
    esg_to_co AS esg (issuer_id) REFERENCES co
  )
  FACTS (
    px.close_px AS close_px COMMENT = 'Closing price',
    px.volume AS volume COMMENT = 'Shares traded',
    px.vwap AS vwap COMMENT = 'Volume-weighted average price (Premium tier)',
    fq.revenue_musd AS revenue_musd COMMENT = 'Revenue, USD millions',
    fq.net_income_musd AS net_income_musd COMMENT = 'Net income, USD millions',
    fq.ebitda_musd AS ebitda_musd COMMENT = 'Reported EBITDA, USD millions (Standard tier and above)',
    fq.adj_ebitda_musd AS adj_ebitda_musd COMMENT = 'Analyst-adjusted EBITDA, USD millions (Premium tier)',
    fq.net_debt_musd AS net_debt_musd COMMENT = 'Net debt, USD millions (Standard tier and above)',
    esg.esg_score AS esg_score COMMENT = 'Overall ESG score 0-100, higher is better',
    esg.env_score AS env_score COMMENT = 'Environmental pillar score (Standard tier and above)',
    esg.social_score AS social_score COMMENT = 'Social pillar score (Standard tier and above)',
    esg.gov_score AS gov_score COMMENT = 'Governance pillar score (Standard tier and above)',
    fq.eps AS eps COMMENT = 'Earnings per share (Standard tier and above)',
    esg.carbon_intensity AS carbon_intensity COMMENT = 'Tonnes CO2e per USD million revenue (Premium tier)'
  )
  DIMENSIONS (
    co.issuer_id AS issuer_id,
    co.issuer_name AS issuer_name WITH SYNONYMS = ('company', 'issuer', 'name'),
    co.ticker AS ticker WITH SYNONYMS = ('symbol'),
    co.sector AS sector COMMENT = 'Technology, Financials, Health Care, Energy, Industrials, Consumer, Utilities or Materials',
    co.region AS region COMMENT = 'North America, EMEA or APAC',
    co.country AS country COMMENT = 'Country of incorporation, ISO alpha-2',
    px.trade_date AS trade_date,
    fq.fiscal_quarter AS fiscal_quarter COMMENT = 'e.g. 2026-Q3 (latest)',
    esg.as_of_month AS as_of_month COMMENT = 'Score month; latest is 2026-11-01',
    esg.controversy_flag AS controversy_flag COMMENT = 'True when a material controversy is open that month (Premium tier)'
  )
  METRICS (
    fq.total_revenue AS SUM(fq.revenue_musd) COMMENT = 'Total revenue, USD millions',
    fq.total_net_income AS SUM(fq.net_income_musd) COMMENT = 'Total net income, USD millions',
    esg.avg_esg_score AS AVG(esg.esg_score) COMMENT = 'Average overall ESG score',
    esg.avg_carbon_intensity AS AVG(esg.carbon_intensity) COMMENT = 'Average carbon intensity (Premium tier)',
    px.avg_close AS AVG(px.close_px) COMMENT = 'Average closing price'
  )
  COMMENT = 'Northwind Issuer Intelligence (fictional, synthetic): ask about issuers, prices, fundamentals and ESG';

-- Grants per tier (same list for the share and the preview roles). Credit events are Premium only.
GRANT USAGE ON SCHEMA PRODUCT TO DATABASE ROLE BASIC_TIER;
GRANT USAGE ON SCHEMA PRODUCT TO DATABASE ROLE STANDARD_TIER;
GRANT USAGE ON SCHEMA PRODUCT TO DATABASE ROLE PREMIUM_TIER;
GRANT SELECT ON VIEW PRODUCT.COMPANY_REFERENCE      TO DATABASE ROLE BASIC_TIER;
GRANT SELECT ON VIEW PRODUCT.DAILY_PRICES           TO DATABASE ROLE BASIC_TIER;
GRANT SELECT ON VIEW PRODUCT.FUNDAMENTALS_QUARTERLY TO DATABASE ROLE BASIC_TIER;
GRANT SELECT ON VIEW PRODUCT.ESG_SCORES             TO DATABASE ROLE BASIC_TIER;
GRANT SELECT ON VIEW PRODUCT.COMPANY_REFERENCE      TO DATABASE ROLE STANDARD_TIER;
GRANT SELECT ON VIEW PRODUCT.DAILY_PRICES           TO DATABASE ROLE STANDARD_TIER;
GRANT SELECT ON VIEW PRODUCT.FUNDAMENTALS_QUARTERLY TO DATABASE ROLE STANDARD_TIER;
GRANT SELECT ON VIEW PRODUCT.ESG_SCORES             TO DATABASE ROLE STANDARD_TIER;
GRANT SELECT ON VIEW PRODUCT.COMPANY_REFERENCE      TO DATABASE ROLE PREMIUM_TIER;
GRANT SELECT ON VIEW PRODUCT.DAILY_PRICES           TO DATABASE ROLE PREMIUM_TIER;
GRANT SELECT ON VIEW PRODUCT.FUNDAMENTALS_QUARTERLY TO DATABASE ROLE PREMIUM_TIER;
GRANT SELECT ON VIEW PRODUCT.ESG_SCORES             TO DATABASE ROLE PREMIUM_TIER;
GRANT SELECT ON VIEW PRODUCT.CREDIT_EVENTS          TO DATABASE ROLE PREMIUM_TIER;
GRANT SELECT ON SEMANTIC VIEW PRODUCT.ISSUER_INTELLIGENCE_SV TO DATABASE ROLE BASIC_TIER;
GRANT SELECT ON SEMANTIC VIEW PRODUCT.ISSUER_INTELLIGENCE_SV TO DATABASE ROLE STANDARD_TIER;
GRANT SELECT ON SEMANTIC VIEW PRODUCT.ISSUER_INTELLIGENCE_SV TO DATABASE ROLE PREMIUM_TIER;

-- The provider team previews the product at the top tier.
GRANT DATABASE ROLE PREMIUM_TIER TO ROLE DPP_DEMO_ROLE;

-- One share per tier, each carrying that tier's database role. Add a consumer account with
--   ALTER SHARE DPP_STANDARD_SHARE ADD ACCOUNTS = <org>.<consumer_account>;
-- or attach the share to a private listing (Provider Studio, or the draft on the Package screen).
CREATE SHARE IF NOT EXISTS DPP_BASIC_SHARE    COMMENT = 'Northwind Issuer Intelligence: Basic tier (synthetic)';
CREATE SHARE IF NOT EXISTS DPP_STANDARD_SHARE COMMENT = 'Northwind Issuer Intelligence: Standard tier (synthetic)';
CREATE SHARE IF NOT EXISTS DPP_PREMIUM_SHARE  COMMENT = 'Northwind Issuer Intelligence: Premium tier (synthetic)';
GRANT USAGE ON DATABASE DATA_PRODUCT_DEMO TO SHARE DPP_BASIC_SHARE;
GRANT USAGE ON DATABASE DATA_PRODUCT_DEMO TO SHARE DPP_STANDARD_SHARE;
GRANT USAGE ON DATABASE DATA_PRODUCT_DEMO TO SHARE DPP_PREMIUM_SHARE;
GRANT DATABASE ROLE BASIC_TIER    TO SHARE DPP_BASIC_SHARE;
GRANT DATABASE ROLE STANDARD_TIER TO SHARE DPP_STANDARD_SHARE;
GRANT DATABASE ROLE PREMIUM_TIER  TO SHARE DPP_PREMIUM_SHARE;

-- -----------------------------------------------------------------------------
-- Part 4. Consumers, entitlements and simulated listing usage (OPS)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE TABLE OPS.CONSUMERS (
  consumer_id VARCHAR, consumer_name VARCHAR, tier VARCHAR, region VARCHAR,
  segment VARCHAR, customer_since DATE, renewal_date DATE
) COMMENT = 'Subscribing firms (fictional)';
INSERT INTO OPS.CONSUMERS VALUES
  ('C01','Kelvaro Asset Management','Premium','North America','Asset manager','2023-03-01','2027-03-31'),
  ('C02','Dunvarra Partners','Standard','North America','Hedge fund','2024-06-01','2027-06-30'),
  ('C03','Selvandi Securities','Standard','EMEA','Broker-dealer','2024-01-15','2027-01-31'),
  ('C04','Quillby Securities','Basic','North America','Broker-dealer','2025-02-01','2027-02-28'),
  ('C05','Ormavia Wealth','Basic','EMEA','Wealth manager','2025-05-01','2027-04-30'),
  ('C06','Trevanti Capital','Premium','EMEA','Asset manager','2022-09-01','2027-09-30'),
  ('C07','Halvenna Investments','Standard','EMEA','Pension fund','2024-10-01','2027-09-30'),
  ('C08','Nebrisa Advisors','Basic','APAC','Wealth manager','2025-07-01','2027-06-30'),
  ('C09','Torvane Partners','Premium','North America','Hedge fund','2023-01-15','2027-01-15'),
  ('C10','Kairovo Asset Management','Standard','APAC','Asset manager','2024-04-01','2027-03-31'),
  ('C11','Fenwarra Capital','Basic','APAC','Hedge fund','2025-09-01','2027-08-31'),
  ('C12','Ilvestra Research','Standard','North America','Research firm','2024-08-01','2027-07-31');

-- What each consumer is entitled to: every shared table at or below its tier.
CREATE OR REPLACE VIEW OPS.ENTITLEMENTS COMMENT = 'Consumer x table entitlements derived from tier' AS
SELECT c.consumer_id, c.consumer_name, c.tier, t.table_name,
       IFF(ct.tier_rank >= tt.tier_rank, IFF(EXISTS (SELECT 1 FROM OPS.PRODUCT_COLUMNS pc JOIN OPS.TIERS x ON x.tier = pc.min_tier
                                                     WHERE pc.table_name = t.table_name AND x.tier_rank > ct.tier_rank), 'Partial', 'Full'), 'None') AS access
FROM OPS.CONSUMERS c JOIN OPS.TIERS ct ON ct.tier = c.tier
CROSS JOIN OPS.PRODUCT_TABLES t JOIN OPS.TIERS tt ON tt.tier = t.min_tier;

-- Simulated listing usage: queries that read each column, per consumer per day, for 180 days.
-- In production this comes from SNOWFLAKE.DATA_SHARING_USAGE.LISTING_ACCESS_HISTORY.
-- Planted stories (data/README.md): 1 Quillby (Basic) keeps reading Premium carbon intensity;
-- 2 CREDIT_EVENTS is never read; 3 Torvane's usage collapses before its January renewal;
-- 4 APAC usage is mostly DAILY_PRICES.
CREATE OR REPLACE TABLE OPS.CONSUMER_USAGE COMMENT = 'Simulated listing access history (synthetic)' AS
WITH days AS (
  SELECT DATEADD(day, -SEQ4(), '2026-11-27'::DATE) AS usage_date FROM TABLE(GENERATOR(ROWCOUNT => 180))
), interest AS (
  SELECT c.consumer_id, c.region, pc.table_name, pc.column_name,
         (2 + OPS.U('w' || c.consumer_id || pc.table_name || pc.column_name) * 9)
         * CASE
             WHEN c.region = 'APAC' AND pc.table_name = 'DAILY_PRICES' THEN 5.5
             WHEN c.region = 'APAC' THEN 0.35
             WHEN c.region = 'EMEA' AND pc.table_name = 'ESG_SCORES' THEN 2.0
             WHEN c.region = 'North America' AND pc.table_name = 'FUNDAMENTALS_QUARTERLY' THEN 1.6
             ELSE 1 END AS base
  FROM OPS.CONSUMERS c JOIN OPS.TIERS ct ON ct.tier = c.tier
  CROSS JOIN OPS.PRODUCT_COLUMNS pc JOIN OPS.TIERS mt ON mt.tier = pc.min_tier
  WHERE mt.tier_rank <= ct.tier_rank                                   -- entitled columns
    AND pc.table_name <> 'CREDIT_EVENTS'                               -- story 2: nobody reads it
    AND (pc.column_name IN ('ISSUER_ID', 'TRADE_DATE', 'AS_OF_MONTH', 'FISCAL_QUARTER', 'ISSUER_NAME', 'TICKER')
         OR OPS.U('k' || c.consumer_id || pc.column_name) > 0.22)
  UNION ALL
  -- Story 1: Quillby (Basic) reads Premium carbon intensity; every value comes back masked.
  SELECT 'C04', 'North America', 'ESG_SCORES', 'CARBON_INTENSITY', 7.5
  UNION ALL
  -- A smaller upsell signal: Kairovo (Standard) tries Premium VWAP.
  SELECT 'C10', 'APAC', 'DAILY_PRICES', 'VWAP', 2.2
), raw AS (
  SELECT d.usage_date, i.consumer_id, i.table_name, i.column_name,
         FLOOR(i.base
               * IFF(DAYOFWEEKISO(d.usage_date) >= 6, 0.2, 1)
               * CASE
                   WHEN i.consumer_id = 'C09' AND d.usage_date > '2026-10-17' THEN 0.12       -- story 3
                   WHEN i.consumer_id = 'C09' AND d.usage_date > '2026-09-27' THEN 0.55
                   WHEN i.consumer_id = 'C04' AND i.column_name = 'CARBON_INTENSITY' AND d.usage_date <= '2026-09-28' THEN 0
                   ELSE 1 END
               * (0.55 + OPS.U('d' || i.consumer_id || i.column_name || i.table_name || d.usage_date) * 0.9)) AS queries
  FROM interest i CROSS JOIN days d
)
SELECT usage_date, consumer_id, table_name, column_name, queries::INT AS queries
FROM raw WHERE queries > 0;

CREATE OR REPLACE VIEW OPS.USAGE_ENRICHED COMMENT = 'Usage with tiers; MASKED_READ when the column is above the consumer tier' AS
SELECT u.*, c.consumer_name, c.tier, c.region, pc.min_tier,
       (mt.tier_rank > ct.tier_rank) AS masked_read
FROM OPS.CONSUMER_USAGE u
JOIN OPS.CONSUMERS c ON c.consumer_id = u.consumer_id
JOIN OPS.TIERS ct ON ct.tier = c.tier
JOIN OPS.PRODUCT_COLUMNS pc ON pc.table_name = u.table_name AND pc.column_name = u.column_name
JOIN OPS.TIERS mt ON mt.tier = pc.min_tier;

-- Per consumer: last 30 days vs the 90 days before (as a 30-day average), masked reads and renewal.
CREATE OR REPLACE VIEW OPS.CONSUMER_SUMMARY COMMENT = 'Usage trend, masked reads and renewal per consumer' AS
WITH cfg AS (SELECT as_of_date FROM OPS.CONFIG), agg AS (
  SELECT u.consumer_id,
         SUM(IFF(u.usage_date > DATEADD(day, -30, cfg.as_of_date), u.queries, 0)) AS reads_30d,
         SUM(IFF(u.usage_date <= DATEADD(day, -30, cfg.as_of_date) AND u.usage_date > DATEADD(day, -120, cfg.as_of_date), u.queries, 0)) / 3.0 AS prior_avg_30d,
         SUM(IFF(u.usage_date > DATEADD(day, -30, cfg.as_of_date) AND u.masked_read, u.queries, 0)) AS masked_reads_30d,
         LISTAGG(DISTINCT IFF(u.masked_read AND u.usage_date > DATEADD(day, -30, cfg.as_of_date), u.table_name || '.' || u.column_name, NULL), ', ') AS masked_columns
  FROM OPS.USAGE_ENRICHED u CROSS JOIN cfg GROUP BY u.consumer_id
)
SELECT c.consumer_id, c.consumer_name, c.tier, c.region, c.segment, c.customer_since, c.renewal_date,
       t.list_price_usd AS annual_fee_usd,
       DATEDIFF(day, (SELECT as_of_date FROM cfg), c.renewal_date) AS days_to_renewal,
       a.reads_30d, ROUND(a.prior_avg_30d)::INT AS prior_avg_30d,
       ROUND(100 * (a.reads_30d - a.prior_avg_30d) / NULLIF(a.prior_avg_30d, 0), 1)::FLOAT AS change_pct,
       a.masked_reads_30d, NULLIF(a.masked_columns, '') AS masked_columns
FROM OPS.CONSUMERS c JOIN OPS.TIERS t ON t.tier = c.tier LEFT JOIN agg a ON a.consumer_id = c.consumer_id;

CREATE OR REPLACE VIEW OPS.TABLE_USAGE COMMENT = 'Reads per table and column over the last 90 days' AS
SELECT pc.position, pc.table_name, pc.column_name, pc.min_tier,
       COALESCE(SUM(u.queries), 0) AS reads_90d,
       COALESCE(SUM(IFF(u.masked_read, u.queries, 0)), 0) AS masked_reads_90d,
       COUNT(DISTINCT u.consumer_id) AS consumers_90d,
       MAX(u.usage_date) AS last_read
FROM OPS.PRODUCT_COLUMNS pc
LEFT JOIN OPS.USAGE_ENRICHED u ON u.table_name = pc.table_name AND u.column_name = pc.column_name
  AND u.usage_date > DATEADD(day, -90, (SELECT as_of_date FROM OPS.CONFIG))
GROUP BY ALL;

CREATE OR REPLACE VIEW OPS.REGION_TABLE_USAGE COMMENT = 'Share of each region''s reads by table, last 90 days' AS
SELECT region, table_name, SUM(queries) AS reads_90d,
       ROUND(100 * SUM(queries) / SUM(SUM(queries)) OVER (PARTITION BY region), 1)::FLOAT AS share_pct
FROM OPS.USAGE_ENRICHED
WHERE usage_date > DATEADD(day, -90, (SELECT as_of_date FROM OPS.CONFIG))
GROUP BY region, table_name;

-- Signals the Usage screen raises. Thresholds are illustrative; tune them to your book.
CREATE OR REPLACE VIEW OPS.USAGE_SIGNALS COMMENT = 'Upsell, churn-risk, unused-table and concentration signals' AS
SELECT 'Upsell' AS signal, consumer_id AS subject_id, consumer_name AS subject,
       masked_reads_30d || ' masked reads of ' || masked_columns || ' in the last 30 days' AS evidence,
       (SELECT list_price_usd FROM OPS.TIERS WHERE tier = 'Premium') - annual_fee_usd AS value_usd, 1 AS sort_key
FROM OPS.CONSUMER_SUMMARY WHERE masked_reads_30d > 0
UNION ALL
SELECT 'Churn risk', consumer_id, consumer_name,
       'Reads down ' || ABS(change_pct) || '% vs the prior 90-day average; renewal in ' || days_to_renewal || ' days',
       annual_fee_usd, 2
FROM OPS.CONSUMER_SUMMARY WHERE change_pct <= -50 AND days_to_renewal <= 120
UNION ALL
SELECT 'Unused table', table_name, table_name, 'No reads by any consumer in the last 90 days', NULL, 3
FROM OPS.TABLE_USAGE GROUP BY table_name HAVING SUM(reads_90d) = 0
UNION ALL
SELECT 'Concentration', region, region,
       table_name || ' is ' || share_pct || '% of ' || region || ' reads in the last 90 days', NULL, 4
FROM OPS.REGION_TABLE_USAGE WHERE share_pct >= 60;

-- Freshness: latest data date per shared table.
CREATE OR REPLACE VIEW OPS.CATALOG_FRESHNESS COMMENT = 'Latest data date and row count per product table' AS
SELECT 'COMPANY_REFERENCE' AS table_name, NULL::DATE AS latest_date, COUNT(*) AS row_count FROM SOURCE.COMPANY_REFERENCE
UNION ALL SELECT 'DAILY_PRICES', MAX(trade_date), COUNT(*) FROM SOURCE.DAILY_PRICES
UNION ALL SELECT 'FUNDAMENTALS_QUARTERLY', MAX(period_end), COUNT(*) FROM SOURCE.FUNDAMENTALS_QUARTERLY
UNION ALL SELECT 'ESG_SCORES', MAX(as_of_month), COUNT(*) FROM SOURCE.ESG_SCORES
UNION ALL SELECT 'CREDIT_EVENTS', MAX(event_date), COUNT(*) FROM SOURCE.CREDIT_EVENTS;

-- Listing drafts written by the Package screen (AI_COMPLETE). Never published by the app.
CREATE OR REPLACE TABLE OPS.LISTING_DRAFTS (
  draft_id NUMBER AUTOINCREMENT, tier VARCHAR, title VARCHAR, subtitle VARCHAR, description VARCHAR,
  sample_questions ARRAY, model VARCHAR, created_by VARCHAR DEFAULT CURRENT_USER(), created_at TIMESTAMP_NTZ DEFAULT SYSDATE()
) COMMENT = 'AI-drafted listing copy per tier (drafts only)';

-- -----------------------------------------------------------------------------
-- Part 5. Cortex Agent for the consumer preview. It answers with Cortex Analyst over the
-- shipped semantic view and runs as the caller's role, so each tier sees only its columns.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE AGENT OPS.PRODUCT_AGENT
  COMMENT = 'Answers consumer questions about Northwind Issuer Intelligence (synthetic)'
  PROFILE = '{"display_name": "Northwind Issuer Intelligence"}'
  FROM SPECIFICATION
  $$
  models:
    orchestration: auto
  orchestration:
    budget: { seconds: 60, tokens: 12000 }
  instructions:
    system: >
      You answer questions about Northwind Issuer Intelligence, a fictional data product with synthetic data.
      The as-of date is 2026-11-27. Use only the data returned by your tool.
    orchestration: >
      Use the IssuerData tool for every question. One tool call when possible.
    response: >
      Answer in two or three sentences, number first. If a requested column comes back empty (NULL), say it is
      not included in the subscriber's tier rather than guessing a value.
  tools:
    - tool_spec: { type: "cortex_analyst_text_to_sql", name: "IssuerData", description: "Issuer reference, daily prices, quarterly fundamentals and ESG scores." }
  tool_resources:
    IssuerData: { semantic_view: "DATA_PRODUCT_DEMO.PRODUCT.ISSUER_INTELLIGENCE_SV", execution_environment: { type: "warehouse", warehouse: "DPP_WH" } }
  $$;

-- Preview roles: each gets exactly one tier's database role (what mounting that share grants),
-- plus the agent to ask questions with.
GRANT DATABASE ROLE BASIC_TIER    TO ROLE DPP_BASIC_CONSUMER;
GRANT DATABASE ROLE STANDARD_TIER TO ROLE DPP_STANDARD_CONSUMER;
GRANT DATABASE ROLE PREMIUM_TIER  TO ROLE DPP_PREMIUM_CONSUMER;
GRANT USAGE ON SCHEMA OPS TO ROLE DPP_BASIC_CONSUMER;
GRANT USAGE ON SCHEMA OPS TO ROLE DPP_STANDARD_CONSUMER;
GRANT USAGE ON SCHEMA OPS TO ROLE DPP_PREMIUM_CONSUMER;
GRANT USAGE ON AGENT OPS.PRODUCT_AGENT TO ROLE DPP_BASIC_CONSUMER;
GRANT USAGE ON AGENT OPS.PRODUCT_AGENT TO ROLE DPP_STANDARD_CONSUMER;
GRANT USAGE ON AGENT OPS.PRODUCT_AGENT TO ROLE DPP_PREMIUM_CONSUMER;

-- Quick checks: the same view through each tier (Basic sees 90 days of prices and no VWAP).
USE ROLE DPP_BASIC_CONSUMER;
SELECT 'Basic' AS tier, COUNT(*) AS price_rows, COUNT(vwap) AS vwap_values FROM DATA_PRODUCT_DEMO.PRODUCT.DAILY_PRICES;
USE ROLE DPP_PREMIUM_CONSUMER;
SELECT 'Premium' AS tier, COUNT(*) AS price_rows, COUNT(vwap) AS vwap_values FROM DATA_PRODUCT_DEMO.PRODUCT.DAILY_PRICES;
USE ROLE DPP_DEMO_ROLE;
SELECT signal, subject, evidence FROM DATA_PRODUCT_DEMO.OPS.USAGE_SIGNALS ORDER BY sort_key, subject;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
