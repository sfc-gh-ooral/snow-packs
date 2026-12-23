-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"cfo-intelligence","version":"2026-12","event":"cleanup","script":"sql/cleanup.sql"}';
-- [/snow-packs:tracking]
-- ============================================================================
-- CFO Intelligence: cleanup. Drops everything sql/setup.sql created: the
-- database (tables, stage, Git repository, dynamic tables, procedure, row
-- access policy, views, semantic view and agent), the warehouse, the Git API
-- integration and both roles. Nothing else is touched. Safe to re-run.
-- ============================================================================
USE ROLE ACCOUNTADMIN;
-- Objects are owned by the example role, so drop them as that role first.
EXECUTE IMMEDIATE $$
BEGIN
  USE ROLE CFO_INTEL_ROLE;
  DROP AGENT IF EXISTS CFO_INTEL.APP.FINANCE_AGENT;
  DROP DATABASE IF EXISTS CFO_INTEL;
EXCEPTION WHEN OTHER THEN NULL; -- the role is already gone
END;
$$;

USE ROLE SYSADMIN;
DROP DATABASE IF EXISTS CFO_INTEL;
DROP WAREHOUSE IF EXISTS CFO_INTEL_WH;

USE ROLE ACCOUNTADMIN;
DROP INTEGRATION IF EXISTS CFO_INTEL_GIT_API;
DROP ROLE IF EXISTS CFO_INTEL_UK_ROLE;
DROP ROLE IF EXISTS CFO_INTEL_ROLE;
SELECT 'CFO Intelligence objects removed' AS STATUS;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
