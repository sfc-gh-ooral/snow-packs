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
