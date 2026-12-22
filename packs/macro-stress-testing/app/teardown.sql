-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"macro-stress-testing","version":"2026-11","event":"cleanup","script":"app/teardown.sql"}';
-- [/snow-packs:tracking]
-- ============================================================================
-- Macro Stress Testing — teardown.sql
-- ----------------------------------------------------------------------------
-- Removes everything created by setup_synthetic.sql / setup.sql by dropping the
-- dedicated database and warehouse. Irreversible — run only when you are done.
-- ============================================================================

DROP DATABASE IF EXISTS SNOWPACK_MACRO_STRESS;
DROP WAREHOUSE IF EXISTS SNOWPACK_MACRO_STRESS_WH;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
