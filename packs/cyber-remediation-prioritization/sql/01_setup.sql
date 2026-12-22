-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"cyber-remediation-prioritization","version":"2026-11","event":"setup","script":"sql/01_setup.sql"}';
-- [/snow-packs:tracking]
-- Cyber Remediation Prioritization: setup. Creates ONLY the objects below.
--   Role       REMEDIATION_DEMO_ROLE  (least privilege for the example)
--   Warehouse  REMEDIATION_DEMO_WH    (XSMALL, 60s auto-suspend)
--   Database   CYBER_REMEDIATION      (schema DATA)
-- Part A needs a role that can create roles, warehouses and databases (e.g. ACCOUNTADMIN).
-- Synthetic data only. Not production, security or compliance advice.

-- ---------- Part A: admin ----------
USE ROLE ACCOUNTADMIN;
CREATE ROLE IF NOT EXISTS REMEDIATION_DEMO_ROLE;
CREATE WAREHOUSE IF NOT EXISTS REMEDIATION_DEMO_WH
  WAREHOUSE_SIZE = 'XSMALL' AUTO_SUSPEND = 60 AUTO_RESUME = TRUE INITIALLY_SUSPENDED = TRUE
  COMMENT = 'Snow Packs: Cyber Remediation Prioritization (warehouse) [snow-packs:cyber-remediation-prioritization@2026-11]';
CREATE DATABASE IF NOT EXISTS CYBER_REMEDIATION
  COMMENT = 'Snow Packs: Cyber Remediation Prioritization (database) [snow-packs:cyber-remediation-prioritization@2026-11]';
CREATE SCHEMA IF NOT EXISTS CYBER_REMEDIATION.DATA
  COMMENT = 'Snow Packs: Cyber Remediation Prioritization (schema) [snow-packs:cyber-remediation-prioritization@2026-11]';

GRANT USAGE, OPERATE ON WAREHOUSE REMEDIATION_DEMO_WH TO ROLE REMEDIATION_DEMO_ROLE;
GRANT OWNERSHIP ON DATABASE CYBER_REMEDIATION TO ROLE REMEDIATION_DEMO_ROLE COPY CURRENT GRANTS;
GRANT OWNERSHIP ON SCHEMA CYBER_REMEDIATION.DATA TO ROLE REMEDIATION_DEMO_ROLE COPY CURRENT GRANTS;
GRANT DATABASE ROLE SNOWFLAKE.CORTEX_USER TO ROLE REMEDIATION_DEMO_ROLE;   -- AI_COMPLETE
SET me = (SELECT CURRENT_USER());
GRANT ROLE REMEDIATION_DEMO_ROLE TO USER IDENTIFIER($me);

-- ---------- Part B: demo role ----------
USE ROLE REMEDIATION_DEMO_ROLE;
USE WAREHOUSE REMEDIATION_DEMO_WH;
USE SCHEMA CYBER_REMEDIATION.DATA;

CREATE OR REPLACE TABLE TEAMS (team_id STRING PRIMARY KEY, team_name STRING);
CREATE OR REPLACE TABLE SERVICES (service_id STRING PRIMARY KEY, service_name STRING, tier NUMBER, owner_team_id STRING);
CREATE OR REPLACE TABLE ASSETS (
  asset_id STRING PRIMARY KEY, asset_name STRING, asset_type STRING, environment STRING,
  internet_facing BOOLEAN, service_id STRING, criticality NUMBER);
CREATE OR REPLACE TABLE FINDINGS (
  finding_id STRING PRIMARY KEY, asset_id STRING, title STRING, severity STRING, cvss_score NUMBER(3,1),
  exploit_available BOOLEAN, known_exploited BOOLEAN, status STRING, fix_type STRING,
  effort_hours NUMBER, opened_date DATE, due_date DATE);

-- Scoring weights live in a table so teams can tune them without editing SQL.
CREATE OR REPLACE TABLE SCORING_WEIGHTS (factor STRING PRIMARY KEY, points NUMBER);
INSERT INTO SCORING_WEIGHTS VALUES
  ('critical', 40), ('high', 25), ('medium', 10), ('low', 3),
  ('known_exploited', 30), ('exploit_available', 12), ('internet_facing', 15),
  ('tier', 6), ('criticality', 3), ('overdue', 15), ('due_soon', 8);

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
