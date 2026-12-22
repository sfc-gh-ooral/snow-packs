-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"cyber-risk-copilot","version":"2026-11","event":"cleanup","script":"sql/99_cleanup.sql"}';
-- [/snow-packs:tracking]
-- Cyber Risk Copilot: cleanup. Removes everything the setup created.
USE ROLE ACCOUNTADMIN;
DROP DATABASE IF EXISTS CYBER_RISK_COPILOT;   -- tables, semantic view, search service, agent
DROP WAREHOUSE IF EXISTS CYBER_COPILOT_WH;
DROP ROLE IF EXISTS CYBER_COPILOT_ROLE;
-- If you deployed the Streamlit app, it lives in CYBER_RISK_COPILOT and is dropped with the database.

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
