-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"insurance-sales-agent","version":"2026-11","event":"cleanup","script":"sql/cleanup.sql"}';
-- [/snow-packs:tracking]
-- =============================================================================
-- Insurance Sales Performance Agent: cleanup
-- Drops everything sql/setup.sql created. Nothing else is touched.
--     snow sql -f sql/cleanup.sql -c <your_connection>
-- =============================================================================
USE ROLE ACCOUNTADMIN;

-- The agent, semantic view, views, tables, stage, and row access policy all live
-- in this database and are dropped with it.
DROP DATABASE IF EXISTS INSURANCE_SALES_DB;
DROP WAREHOUSE IF EXISTS INSURANCE_SALES_WH;
DROP ROLE IF EXISTS INSURANCE_SALES_DEMO_ROLE;
DROP ROLE IF EXISTS INSURANCE_SALES_REP_ROLE;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
