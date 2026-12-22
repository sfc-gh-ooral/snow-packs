-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"merchant-attrition","version":"2026-11","event":"cleanup","script":"app/teardown.sql"}';
-- [/snow-packs:tracking]
-- ============================================================================
-- Merchant Attrition Early-Warning — teardown.sql
-- ----------------------------------------------------------------------------
-- Removes everything this pack creates: the dedicated database (all tables,
-- views, semantic view, agent, and output table in SNOWPACK_MERCHANT_ATTRITION.CORE)
-- and the dedicated warehouse. Safe to re-run.
-- ============================================================================

DROP DATABASE IF EXISTS SNOWPACK_MERCHANT_ATTRITION;
DROP WAREHOUSE IF EXISTS SNOWPACK_MERCHANT_ATTRITION_WH;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
