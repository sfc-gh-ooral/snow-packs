-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"site-selection","version":"2026-11","event":"cleanup","script":"app/teardown.sql"}';
-- [/snow-packs:tracking]
-- ============================================================================
-- Geographic Expansion & Site Selection — teardown.sql
-- ----------------------------------------------------------------------------
-- Removes everything this pack created: the dedicated database (with all of its
-- objects — tables, views, semantic view, agent, reports) and the warehouse.
-- Safe to run multiple times (IF EXISTS). This is irreversible.
-- ============================================================================

DROP DATABASE IF EXISTS SNOWPACK_SITE_SELECTION;
DROP WAREHOUSE IF EXISTS SNOWPACK_SITE_SELECTION_WH;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
