-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"cross-border-fx","version":"2026-11","event":"cleanup","script":"app/teardown.sql"}';
-- [/snow-packs:tracking]
-- ============================================================================
-- Cross-Border & FX — teardown.sql
-- ----------------------------------------------------------------------------
-- Removes everything created by setup.sql / setup_synthetic.sql: the dedicated
-- database (with all tables, views, the semantic view and the agent) and the
-- dedicated warehouse. Safe to re-run.
-- ============================================================================

DROP DATABASE IF EXISTS SNOWPACK_CROSS_BORDER_FX;
DROP WAREHOUSE IF EXISTS SNOWPACK_CROSS_BORDER_FX_WH;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
