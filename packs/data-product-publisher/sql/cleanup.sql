-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"data-product-publisher","version":"2026-12","event":"cleanup","script":"sql/cleanup.sql"}';
-- [/snow-packs:tracking]
-- =============================================================================
-- Data Product Publisher: cleanup
-- Drops everything sql/setup.sql created. Dropping the database removes its schemas, tables,
-- secure views, masking policies, semantic view, Cortex Agent and database roles.
-- Safe to run more than once.
-- =============================================================================
USE ROLE ACCOUNTADMIN;
-- setup.sql grants DPP_DEMO_ROLE to SYSADMIN, so ACCOUNTADMIN inherits ownership of what the
-- pack role created and can drop it directly.
DROP SHARE IF EXISTS DPP_BASIC_SHARE;
DROP SHARE IF EXISTS DPP_STANDARD_SHARE;
DROP SHARE IF EXISTS DPP_PREMIUM_SHARE;
DROP DATABASE IF EXISTS DATA_PRODUCT_DEMO;
DROP WAREHOUSE IF EXISTS DPP_WH;
DROP ROLE IF EXISTS DPP_BASIC_CONSUMER;
DROP ROLE IF EXISTS DPP_STANDARD_CONSUMER;
DROP ROLE IF EXISTS DPP_PREMIUM_CONSUMER;
DROP ROLE IF EXISTS DPP_DEMO_ROLE;

-- Confirm nothing is left (each should return no rows).
SHOW SHARES LIKE 'DPP_%';
SHOW DATABASES LIKE 'DATA_PRODUCT_DEMO';
SHOW WAREHOUSES LIKE 'DPP_%';
SHOW ROLES LIKE 'DPP_%';

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
