-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"governed-context-layer","version":"2026-11","event":"cleanup","script":"sql/cleanup.sql"}';
-- [/snow-packs:tracking]
-- =============================================================================
-- One Answer Across Agents (governed context layer): cleanup
-- Drops everything sql/setup.sql created. The database drop removes its tables, views,
-- tags, semantic views, Cortex Search service, Cortex Agents, procedures, and task.
-- =============================================================================
USE ROLE ACCOUNTADMIN;

DROP DATABASE IF EXISTS GOVERNED_CONTEXT_DEMO;
DROP WAREHOUSE IF EXISTS GCL_WH;
DROP ROLE IF EXISTS GCL_DEMO_ROLE;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
