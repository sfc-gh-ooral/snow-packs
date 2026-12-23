-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"dispute-intelligence","version":"2026-11","event":"cleanup","script":"app/teardown.sql"}';
-- [/snow-packs:tracking]
-- ============================================================================
-- Chargeback & Dispute Intelligence — teardown.sql
-- ----------------------------------------------------------------------------
-- Removes everything created by app/setup_synthetic.sql or app/setup.sql:
-- the dedicated database (all dispute tables, views, semantic view, agent,
-- reports table) and the dedicated warehouse. Irreversible.
-- ============================================================================

DROP DATABASE IF EXISTS SNOWPACK_DISPUTE_INTEL;
DROP WAREHOUSE IF EXISTS SNOWPACK_DISPUTE_INTEL_WH;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
