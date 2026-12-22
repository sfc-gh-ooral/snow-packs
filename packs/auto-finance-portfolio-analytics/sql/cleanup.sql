-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"auto-finance-portfolio-analytics","version":"2026-11","event":"cleanup","script":"sql/cleanup.sql"}';
-- [/snow-packs:tracking]
-- ============================================================================
-- Auto Finance Portfolio Analytics: cleanup
-- Drops everything sql/setup.sql created. Run top to bottom.
-- ============================================================================
USE ROLE SYSADMIN;
-- The database holds the tables, views, functions, semantic view, and Cortex Agent.
DROP AGENT IF EXISTS AUTO_FINANCE_EXAMPLE.LENDING.AUTO_FINANCE_AGENT;
DROP DATABASE IF EXISTS AUTO_FINANCE_EXAMPLE;
DROP WAREHOUSE IF EXISTS AUTO_FINANCE_WH;

USE ROLE ACCOUNTADMIN;
DROP ROLE IF EXISTS AUTO_FINANCE_ROLE;
-- Removes the role from setups created before the December 2026 rename.
DROP ROLE IF EXISTS AUTO_FINANCE_DEMO_ROLE;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
