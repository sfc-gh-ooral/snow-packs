-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"contact-driver-analytics","version":"2026-12","event":"cleanup","script":"sql/cleanup.sql"}';
-- [/snow-packs:tracking]
-- =============================================================================
-- Contact Driver Analytics: cleanup
-- Drops everything sql/setup.sql created. The database drop removes its tables,
-- views, and functions.
-- =============================================================================
USE ROLE ACCOUNTADMIN;

DROP DATABASE IF EXISTS CONTACT_DRIVER_EXAMPLE;
DROP WAREHOUSE IF EXISTS CONTACT_DRIVER_WH;
DROP ROLE IF EXISTS CONTACT_DRIVER_ROLE;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
