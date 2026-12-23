-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"loss-triangle-suite","version":"2026-11","event":"cleanup","script":"sql/cleanup.sql"}';
-- [/snow-packs:tracking]
-- ============================================================================
-- Loss Triangle Analysis: cleanup
-- Drops everything sql/setup.sql and sql/cortex-agent.sql created. Dropping the
-- database removes its schema, tables, views, semantic view, and Cortex Agent.
-- ============================================================================
USE ROLE ACCOUNTADMIN;

DROP DATABASE IF EXISTS LOSS_TRIANGLE_EXAMPLE;
DROP WAREHOUSE IF EXISTS LOSS_TRIANGLE_WH;
DROP ROLE IF EXISTS LOSS_TRIANGLE_ROLE;

-- If you registered a key pair only for this example, also run:
-- ALTER USER <YOUR_USER> UNSET RSA_PUBLIC_KEY_2;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
