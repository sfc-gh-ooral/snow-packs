-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"identity-governance-hygiene","version":"2026-12","event":"cleanup","script":"sql/cleanup.sql"}';
-- [/snow-packs:tracking]
-- =============================================================================
-- Identity Governance Hygiene: cleanup
-- Drops everything sql/setup.sql created. Dropping the database removes its tables, views,
-- semantic view, Cortex Agent, stage, file format, and Git repository clone.
-- =============================================================================
USE ROLE ACCOUNTADMIN;

DROP DATABASE IF EXISTS IDENTITY_GOVERNANCE_HYGIENE_DB;
DROP WAREHOUSE IF EXISTS IDENTITY_GOVERNANCE_HYGIENE_WH;
DROP INTEGRATION IF EXISTS IDENTITY_GOVERNANCE_HYGIENE_GIT_API;
DROP ROLE IF EXISTS IDENTITY_GOVERNANCE_HYGIENE_RUNTIME;

-- Confirm nothing is left (each should return no rows).
SHOW DATABASES LIKE 'IDENTITY_GOVERNANCE_HYGIENE_%';
SHOW WAREHOUSES LIKE 'IDENTITY_GOVERNANCE_HYGIENE_%';
SHOW INTEGRATIONS LIKE 'IDENTITY_GOVERNANCE_HYGIENE_%';
SHOW ROLES LIKE 'IDENTITY_GOVERNANCE_HYGIENE_%';

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
