-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"real-time-payments-lakehouse","version":"2026-12","event":"cleanup","script":"sql/cleanup.sql"}';
-- [/snow-packs:tracking]
-- Real-Time Payments Lakehouse: cleanup. Removes everything sql/setup.sql created.
-- Safe to run more than once. Stop scripts/stream_events.py first.
USE ROLE ACCOUNTADMIN;

-- Objects are owned by the example role, so drop them as that role when it still exists.
EXECUTE IMMEDIATE $$
BEGIN
  USE ROLE RTP_LAKEHOUSE_ROLE;
  ALTER ALERT IF EXISTS RTP_LAKEHOUSE.APP.PAYMENT_BREACH_ALERT SUSPEND;
  DROP DATABASE IF EXISTS RTP_LAKEHOUSE;   -- Iceberg table, pipe, Dynamic Tables, Alert, semantic view, agent
  DROP WAREHOUSE IF EXISTS RTP_LAKEHOUSE_WH;
EXCEPTION WHEN OTHER THEN NULL;            -- role already gone: nothing of ours is left to drop as it
END;
$$;

USE ROLE ACCOUNTADMIN;
DROP DATABASE IF EXISTS RTP_LAKEHOUSE;
DROP WAREHOUSE IF EXISTS RTP_LAKEHOUSE_WH;
DROP ROLE IF EXISTS RTP_LAKEHOUSE_ROLE;

SHOW DATABASES LIKE 'RTP_LAKEHOUSE';

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
