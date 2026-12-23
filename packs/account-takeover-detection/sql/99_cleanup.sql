-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"account-takeover-detection","version":"2026-11","event":"cleanup","script":"sql/99_cleanup.sql"}';
-- [/snow-packs:tracking]
-- Account Takeover Detection: cleanup. Removes everything the setup created.
-- ATO_DEMO_ROLE owns the database (see 01_setup.sql), so it drops the database first.
USE ROLE ATO_DEMO_ROLE;
DROP DATABASE IF EXISTS ACCOUNT_TAKEOVER;   -- tables, rule views, alerts view, case summaries
USE ROLE ACCOUNTADMIN;
DROP WAREHOUSE IF EXISTS ATO_DEMO_WH;
DROP ROLE IF EXISTS ATO_DEMO_ROLE;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
