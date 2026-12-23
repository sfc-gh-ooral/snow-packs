-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"regulatory-change-tracker","version":"2026-11","event":"cleanup","script":"sql/cleanup.sql"}';
-- [/snow-packs:tracking]
-- =============================================================================
-- Regulatory Change Tracker: cleanup
-- Drops everything sql/setup.sql created. The database drop removes its tables, views,
-- stage and files, stream, task, procedure, Cortex Search service, agent, and Git
-- repository clone.
-- =============================================================================
-- Objects are owned by the example role, so drop them as that role first.
USE ROLE REG_CHANGE_DEMO_ROLE;
ALTER TASK IF EXISTS REG_CHANGE_DEMO.RCT.PROCESS_NOTICES_TASK SUSPEND;
DROP DATABASE IF EXISTS REG_CHANGE_DEMO;
DROP WAREHOUSE IF EXISTS REG_CHANGE_WH;

USE ROLE ACCOUNTADMIN;
DROP INTEGRATION IF EXISTS REG_CHANGE_GIT_API;
DROP ROLE IF EXISTS REG_CHANGE_DEMO_ROLE;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
