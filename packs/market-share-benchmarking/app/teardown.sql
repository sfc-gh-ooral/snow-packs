-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"market-share-benchmarking","version":"2026-11","event":"cleanup","script":"app/teardown.sql"}';
-- [/snow-packs:tracking]
-- ============================================================================
-- Market Share & Vertical Benchmarking — teardown.sql
-- ----------------------------------------------------------------------------
-- Removes everything this pack created: the dedicated database (all tables,
-- views, semantic view, reports table, and agent) and the dedicated warehouse.
-- Safe to run repeatedly. Does NOT touch the Marketplace "Financial Data
-- Package" listing (unmount that from Snowsight if you no longer need it).
-- ============================================================================

DROP DATABASE IF EXISTS SNOWPACK_MARKET_SHARE;
DROP WAREHOUSE IF EXISTS SNOWPACK_MARKET_SHARE_WH;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
