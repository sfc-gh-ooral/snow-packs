-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"private-markets-deal-room","version":"2026-12","event":"cleanup","script":"sql/cleanup.sql"}';
-- [/snow-packs:tracking]
-- =============================================================================
-- Private Markets Deal Room: cleanup
-- Drops everything sql/setup.sql created. The database drop removes its tables, views,
-- stages, UDFs, semantic view, Cortex Search service, Cortex Agent, and Git repository clone.
-- Objects are owned by PMDR_DEMO_ROLE, so they are dropped as that role first.
-- Safe to re-run: if the role no longer exists, the ACCOUNTADMIN block at the end still runs.
-- =============================================================================
USE ROLE ACCOUNTADMIN;
EXECUTE IMMEDIATE $$
BEGIN
  USE ROLE PMDR_DEMO_ROLE;
  DROP DATABASE IF EXISTS PRIVATE_MARKETS_DEMO;
  DROP WAREHOUSE IF EXISTS PMDR_WH;
EXCEPTION WHEN OTHER THEN NULL;
END;
$$;

USE ROLE ACCOUNTADMIN;
DROP DATABASE IF EXISTS PRIVATE_MARKETS_DEMO;
DROP WAREHOUSE IF EXISTS PMDR_WH;
DROP INTEGRATION IF EXISTS PMDR_GIT_API;
DROP ROLE IF EXISTS PMDR_DEMO_ROLE;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
