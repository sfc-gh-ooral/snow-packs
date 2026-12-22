-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"verified-bank-research","version":"2026-11","event":"cleanup","script":"app/teardown.sql"}';
-- [/snow-packs:tracking]
-- ============================================================================
-- Verified Bank Research — teardown.sql
-- ----------------------------------------------------------------------------
-- Removes everything this Snow Pack created. Drops the dedicated database
-- (and all objects within it) and the dedicated warehouse. Safe to re-run.
-- ============================================================================

DROP DATABASE IF EXISTS SNOWPACK_BANK_RESEARCH;
DROP WAREHOUSE IF EXISTS SNOWPACK_BANK_RESEARCH_WH;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
