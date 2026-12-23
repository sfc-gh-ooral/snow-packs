-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"institutional-client-reporting","version":"2026-12","event":"cleanup","script":"sql/cleanup.sql"}';
-- [/snow-packs:tracking]
-- =============================================================================
-- Institutional Client Reporting: cleanup
-- Drops everything sql/setup.sql created. Dropping the database removes its schemas, tables,
-- dynamic tables, views, row access policy, semantic view and Cortex Agent. Safe to re-run.
-- =============================================================================
USE ROLE ACCOUNTADMIN;
-- setup.sql grants ICR_FIRM_ROLE to SYSADMIN, so ACCOUNTADMIN inherits ownership of what the
-- firm role created and can drop it directly.
DROP SHARE IF EXISTS ICR_C01_SHARE;
DROP SHARE IF EXISTS ICR_C02_SHARE;
DROP SHARE IF EXISTS ICR_C03_SHARE;
DROP SHARE IF EXISTS ICR_C04_SHARE;
DROP SHARE IF EXISTS ICR_C05_SHARE;
DROP SHARE IF EXISTS ICR_C06_SHARE;
DROP DATABASE IF EXISTS INSTITUTIONAL_REPORTING_DEMO;
DROP WAREHOUSE IF EXISTS ICR_WH;
DROP ROLE IF EXISTS ICR_CLIENT_C01;
DROP ROLE IF EXISTS ICR_CLIENT_C02;
DROP ROLE IF EXISTS ICR_CLIENT_C03;
DROP ROLE IF EXISTS ICR_CLIENT_C04;
DROP ROLE IF EXISTS ICR_CLIENT_C05;
DROP ROLE IF EXISTS ICR_CLIENT_C06;
DROP ROLE IF EXISTS ICR_FIRM_ROLE;

-- Confirm nothing is left (each should return no rows).
SHOW SHARES LIKE 'ICR_%';
SHOW DATABASES LIKE 'INSTITUTIONAL_REPORTING_DEMO';
SHOW WAREHOUSES LIKE 'ICR_%';
SHOW ROLES LIKE 'ICR_%';

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
