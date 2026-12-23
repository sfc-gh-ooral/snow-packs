-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"market-data-discovery","version":"2026-11","event":"cleanup","script":"sql/cleanup.sql"}';
-- [/snow-packs:tracking]
-- =============================================================================
-- Market Data Discovery Agent: cleanup
-- Drops everything sql/setup.sql created. Dropping the databases removes their tables, views,
-- semantic view, Cortex Search service, Cortex Agent, stage, and Git repository clone.
-- =============================================================================
USE ROLE ACCOUNTADMIN;

DROP SHARE IF EXISTS MDD_ACME_SHARE;
DROP DATABASE IF EXISTS MARKET_DATA_DISCOVERY;
DROP DATABASE IF EXISTS ACME_MARKET_DATA;
DROP WAREHOUSE IF EXISTS MDD_WH;
DROP INTEGRATION IF EXISTS MDD_GIT_API;
DROP ROLE IF EXISTS MDD_ANALYST_ROLE;
DROP ROLE IF EXISTS MDD_DEMO_ROLE;

-- Confirm nothing is left (each should return no rows).
SHOW SHARES LIKE 'MDD_%';
SHOW DATABASES LIKE 'ACME_MARKET_DATA';
SHOW DATABASES LIKE 'MARKET_DATA_DISCOVERY';
SHOW WAREHOUSES LIKE 'MDD_%';
SHOW INTEGRATIONS LIKE 'MDD_%';
SHOW ROLES LIKE 'MDD_%';

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
