-- [snow-packs:tracking]
-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.
ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"identity-governance-hygiene","version":"2026-12","event":"setup","script":"sql/setup.sql"}';
-- [/snow-packs:tracking]
-- =============================================================================
-- Identity Governance Hygiene: setup
-- Run the whole script in one session (Snowsight worksheet: Run All) as a user with ACCOUNTADMIN.
-- ACCOUNTADMIN only does the account-level steps (the runtime role, its Cortex grant, the Git API
-- integration); the warehouse, database, and everything in them are created and owned by SYSADMIN.
-- Everything is synthetic. Re-running is safe but RESETS the demo: tables are recreated and recorded
-- decisions are removed. sql/cleanup.sql removes every object created here.
-- =============================================================================
USE ROLE ACCOUNTADMIN;
SET INSTALLER = CURRENT_USER();

-- -----------------------------------------------------------------------------
-- Part 1. Account-level steps (ACCOUNTADMIN): runtime role and Git access to the public repository
-- -----------------------------------------------------------------------------
CREATE ROLE IF NOT EXISTS IDENTITY_GOVERNANCE_HYGIENE_RUNTIME COMMENT = 'Least-privilege role the app uses in Live mode';
GRANT DATABASE ROLE SNOWFLAKE.CORTEX_USER TO ROLE IDENTITY_GOVERNANCE_HYGIENE_RUNTIME;
-- Live mode runs as the runtime role: give it to the user running setup, and keep it under SYSADMIN.
GRANT ROLE IDENTITY_GOVERNANCE_HYGIENE_RUNTIME TO USER IDENTIFIER($INSTALLER);
GRANT ROLE IDENTITY_GOVERNANCE_HYGIENE_RUNTIME TO ROLE SYSADMIN;

CREATE API INTEGRATION IF NOT EXISTS IDENTITY_GOVERNANCE_HYGIENE_GIT_API
  API_PROVIDER = git_https_api
  API_ALLOWED_PREFIXES = ('https://github.com/sfc-gh-gcohen/')
  ENABLED = TRUE
  COMMENT = 'Identity Governance Hygiene example: public repo, no credentials';
GRANT USAGE ON INTEGRATION IDENTITY_GOVERNANCE_HYGIENE_GIT_API TO ROLE SYSADMIN;

-- -----------------------------------------------------------------------------
-- Part 1b. Dedicated warehouse and database, owned by SYSADMIN
-- -----------------------------------------------------------------------------
USE ROLE SYSADMIN;
CREATE WAREHOUSE IF NOT EXISTS IDENTITY_GOVERNANCE_HYGIENE_WH
  WITH WAREHOUSE_SIZE = 'XSMALL' AUTO_SUSPEND = 60 AUTO_RESUME = TRUE INITIALLY_SUSPENDED = TRUE
  COMMENT = 'Identity Governance Hygiene example (synthetic data) [snow-packs:identity-governance-hygiene@2026-12]';
CREATE DATABASE IF NOT EXISTS IDENTITY_GOVERNANCE_HYGIENE_DB COMMENT = 'Identity Governance Hygiene example (synthetic data) [snow-packs:identity-governance-hygiene@2026-12]';
CREATE SCHEMA IF NOT EXISTS IDENTITY_GOVERNANCE_HYGIENE_DB.CORE COMMENT = 'Identities, access, sign-in methods, and remediation findings [snow-packs:identity-governance-hygiene@2026-12]';
CREATE SCHEMA IF NOT EXISTS IDENTITY_GOVERNANCE_HYGIENE_DB.AUDIT COMMENT = 'Human review decisions written by the app [snow-packs:identity-governance-hygiene@2026-12]';

USE DATABASE IDENTITY_GOVERNANCE_HYGIENE_DB;
USE SCHEMA CORE;
USE WAREHOUSE IDENTITY_GOVERNANCE_HYGIENE_WH;

-- Load the synthetic CSVs from the public repository (Git repository clone + stage).
CREATE OR REPLACE GIT REPOSITORY IDENTITY_GOVERNANCE_HYGIENE_REPO
  API_INTEGRATION = IDENTITY_GOVERNANCE_HYGIENE_GIT_API
  ORIGIN = 'https://github.com/sfc-gh-ooral/snow-packs.git';
CREATE STAGE IF NOT EXISTS IDENTITY_DATA COMMENT = 'Synthetic CSVs copied from the repository';
COPY FILES INTO @IDENTITY_DATA FROM @IDENTITY_GOVERNANCE_HYGIENE_REPO/branches/main/data/csv/;
-- Quoted empty fields stay empty strings; bare empty fields load as NULL.
CREATE OR REPLACE FILE FORMAT IDENTITY_CSV
  TYPE = CSV COMPRESSION = GZIP SKIP_HEADER = 1 FIELD_OPTIONALLY_ENCLOSED_BY = '"' EMPTY_FIELD_AS_NULL = TRUE;

-- -----------------------------------------------------------------------------
-- Part 2. Tables, loaded from the stage (column order matches scripts/generate-data.mjs)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE TABLE IDENTITIES (
  identity_id VARCHAR, display_name VARCHAR, email VARCHAR, department VARCHAR, title VARCHAR,
  manager_name VARCHAR, lifecycle_state VARCHAR, joined_on DATE, left_on DATE)
  COMMENT = 'Workforce identities with department, title, manager, and lifecycle state';
CREATE OR REPLACE TABLE APPLICATIONS (application_id VARCHAR, application_name VARCHAR, owner_name VARCHAR, criticality VARCHAR)
  COMMENT = 'Business applications and their accountable owners';
CREATE OR REPLACE TABLE ACCOUNTS (account_id VARCHAR, identity_id VARCHAR, account_name VARCHAR, account_status VARCHAR)
  COMMENT = 'Directory accounts, one per identity';
CREATE OR REPLACE TABLE ENTITLEMENTS (
  entitlement_id VARCHAR, application_id VARCHAR, entitlement_name VARCHAR, permission_code VARCHAR,
  access_level VARCHAR, description VARCHAR, risk_level VARCHAR, owner_name VARCHAR)
  COMMENT = 'Entitlement catalog: business label, access level, risk, owner, and description';
CREATE OR REPLACE TABLE DIRECTORY_GROUPS (group_id VARCHAR, group_name VARCHAR, description VARCHAR)
  COMMENT = 'Directory groups that grant access';
CREATE OR REPLACE TABLE ASSIGNMENTS (
  assignment_id VARCHAR, identity_id VARCHAR, entitlement_id VARCHAR, group_id VARCHAR,
  assigned_on DATE, source VARCHAR, last_used_on DATE)
  COMMENT = 'Access inventory: identity-to-entitlement assignments, direct or through a group';
CREATE OR REPLACE TABLE AUTHENTICATION_METHODS (
  authentication_id VARCHAR, identity_id VARCHAR, method VARCHAR, enrolled_on DATE, last_used_on DATE, phishing_resistant BOOLEAN)
  COMMENT = 'Enrolled sign-in methods per identity';
CREATE OR REPLACE TABLE REMEDIATION_PROPOSALS (
  proposal_id VARCHAR, use_case VARCHAR, use_case_label VARCHAR, object_type VARCHAR, object_id VARCHAR,
  object_name VARCHAR, identity_id VARCHAR, current_value VARCHAR, proposed_value VARCHAR, evidence VARCHAR,
  confidence NUMBER(4, 2), owner_name VARCHAR, severity VARCHAR, opened_on DATE, sla_due_on DATE,
  sla_state VARCHAR, status VARCHAR)
  COMMENT = 'Findings detected by the generator rules, each with evidence, owner, and SLA';

COPY INTO IDENTITIES             FROM @IDENTITY_DATA/identities.csv.gz             FILE_FORMAT = (FORMAT_NAME = IDENTITY_CSV);
COPY INTO APPLICATIONS           FROM @IDENTITY_DATA/applications.csv.gz           FILE_FORMAT = (FORMAT_NAME = IDENTITY_CSV);
COPY INTO ACCOUNTS               FROM @IDENTITY_DATA/accounts.csv.gz               FILE_FORMAT = (FORMAT_NAME = IDENTITY_CSV);
COPY INTO ENTITLEMENTS           FROM @IDENTITY_DATA/entitlements.csv.gz           FILE_FORMAT = (FORMAT_NAME = IDENTITY_CSV);
COPY INTO DIRECTORY_GROUPS       FROM @IDENTITY_DATA/directory_groups.csv.gz       FILE_FORMAT = (FORMAT_NAME = IDENTITY_CSV);
COPY INTO ASSIGNMENTS            FROM @IDENTITY_DATA/assignments.csv.gz            FILE_FORMAT = (FORMAT_NAME = IDENTITY_CSV);
COPY INTO AUTHENTICATION_METHODS FROM @IDENTITY_DATA/authentication_methods.csv.gz FILE_FORMAT = (FORMAT_NAME = IDENTITY_CSV);
COPY INTO REMEDIATION_PROPOSALS  FROM @IDENTITY_DATA/remediation_proposals.csv.gz  FILE_FORMAT = (FORMAT_NAME = IDENTITY_CSV);

CREATE OR REPLACE TABLE PACK_METADATA (seed NUMBER, as_of_date DATE, sla_policy VARCHAR)
  COMMENT = 'Generator seed and demonstration date';
INSERT INTO PACK_METADATA VALUES (20261210, '2026-12-01', 'calendar days; due on the demonstration date is DUE');

CREATE OR REPLACE TABLE AUDIT.REMEDIATION_DECISIONS (
  decision_id VARCHAR, proposal_id VARCHAR, decision VARCHAR, final_value VARCHAR, comment VARCHAR,
  decided_by VARCHAR, decided_at TIMESTAMP_TZ, request_id VARCHAR)
  COMMENT = 'Human decisions recorded from the app (insert-only for the runtime role)';

-- -----------------------------------------------------------------------------
-- Part 3. Views the app reads
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW REMEDIATION_QUEUE AS
-- One decision per finding: the first one recorded counts. The app writes with a conditional MERGE, and if two
-- reviewers still race, the later row stays in the audit trail but doesn't change the finding's status.
WITH latest_decision AS (
  SELECT d.*, ROW_NUMBER() OVER (PARTITION BY d.proposal_id ORDER BY d.decided_at, d.decision_id) AS rn
  FROM AUDIT.REMEDIATION_DECISIONS d
)
SELECT
  p.*,
  COALESCE(ld.decision, p.status) AS effective_status,
  ld.decision AS latest_decision,
  ld.final_value, ld.comment, ld.decided_by, ld.decided_at
FROM REMEDIATION_PROPOSALS p
LEFT JOIN latest_decision ld ON ld.proposal_id = p.proposal_id AND ld.rn = 1;

CREATE OR REPLACE VIEW USE_CASE_SUMMARY AS
SELECT
  use_case, use_case_label, COUNT(*) AS findings,
  COUNT_IF(effective_status = 'OPEN') AS open_count,
  COUNT_IF(effective_status IN ('ACCEPT', 'EDIT')) AS accepted_count,
  COUNT_IF(effective_status = 'REJECT') AS rejected_count,
  COUNT_IF(effective_status = 'ESCALATE') AS escalated_count,
  COUNT(*) / NULLIF((SELECT COUNT(*) FROM IDENTITIES), 0)::FLOAT AS finding_rate
FROM REMEDIATION_QUEUE
GROUP BY use_case, use_case_label;

CREATE OR REPLACE VIEW IDENTITY_SUMMARY AS
SELECT i.*, COUNT(q.proposal_id) AS finding_count
FROM IDENTITIES i
LEFT JOIN REMEDIATION_QUEUE q ON q.identity_id = i.identity_id
GROUP BY i.identity_id, i.display_name, i.email, i.department, i.title, i.manager_name, i.lifecycle_state, i.joined_on, i.left_on;

CREATE OR REPLACE VIEW IDENTITY_ACCESS AS
SELECT a.assignment_id, a.identity_id, a.source, a.assigned_on, a.last_used_on,
       app.application_name, e.entitlement_name, e.permission_code, e.access_level, e.risk_level
FROM ASSIGNMENTS a
JOIN ENTITLEMENTS e ON e.entitlement_id = a.entitlement_id
JOIN APPLICATIONS app ON app.application_id = e.application_id;

-- -----------------------------------------------------------------------------
-- Part 4. Identity Agent: semantic view for Cortex Analyst plus a Cortex Agent over it
-- -----------------------------------------------------------------------------
CREATE OR REPLACE SEMANTIC VIEW IDENTITY_GOVERNANCE_SV
  TABLES (
    people AS IDENTITY_GOVERNANCE_HYGIENE_DB.CORE.IDENTITIES PRIMARY KEY (identity_id)
      COMMENT = 'Workforce identities: one row per person, with department, title, manager, and lifecycle state',
    access AS IDENTITY_GOVERNANCE_HYGIENE_DB.CORE.IDENTITY_ACCESS PRIMARY KEY (assignment_id)
      COMMENT = 'Access inventory: one row per identity-to-entitlement assignment, with application and access level',
    auth AS IDENTITY_GOVERNANCE_HYGIENE_DB.CORE.AUTHENTICATION_METHODS PRIMARY KEY (authentication_id)
      COMMENT = 'Enrolled sign-in methods per identity. PASSKEY is phishing-resistant; TOTP and PASSWORD are not.',
    findings AS IDENTITY_GOVERNANCE_HYGIENE_DB.CORE.REMEDIATION_QUEUE PRIMARY KEY (proposal_id)
      COMMENT = 'Identity hygiene findings awaiting or after a human decision. EFFECTIVE_STATUS OPEN means no decision yet.'
  )
  RELATIONSHIPS (
    access_to_people AS access (identity_id) REFERENCES people,
    auth_to_people AS auth (identity_id) REFERENCES people,
    findings_to_people AS findings (identity_id) REFERENCES people
  )
  FACTS (
    findings.confidence AS confidence COMMENT = 'Detection confidence between 0 and 1'
  )
  DIMENSIONS (
    people.identity_id AS identity_id COMMENT = 'Identity key such as ID-0013',
    people.display_name AS display_name WITH SYNONYMS = ('person', 'employee', 'name', 'user') COMMENT = 'Full name of the person',
    people.email AS email,
    people.department AS department WITH SYNONYMS = ('team', 'business unit'),
    people.title AS title WITH SYNONYMS = ('job title', 'role') COMMENT = 'Job title. Manager and Director are people managers.',
    people.manager_name AS manager_name WITH SYNONYMS = ('manager', 'line manager'),
    people.lifecycle_state AS lifecycle_state WITH SYNONYMS = ('status', 'employment status') COMMENT = 'ACTIVE or INACTIVE (left the organization)',
    people.left_on AS left_on COMMENT = 'Date an inactive identity left',
    access.application_name AS application_name WITH SYNONYMS = ('application', 'app', 'system'),
    access.entitlement_name AS entitlement_name WITH SYNONYMS = ('entitlement', 'permission', 'access') COMMENT = 'Business label such as Finance: Administer access',
    access.access_level AS access_level COMMENT = 'View, Manage, or Administer',
    access.assignment_source AS source COMMENT = 'DIRECT or GROUP assignment',
    access.access_risk_level AS risk_level COMMENT = 'MEDIUM, HIGH, or CRITICAL',
    access.access_last_used_on AS last_used_on,
    auth.auth_method AS method WITH SYNONYMS = ('sign-in method', 'MFA', 'authentication') COMMENT = 'PASSKEY, TOTP, or PASSWORD',
    auth.phishing_resistant AS phishing_resistant COMMENT = 'TRUE only for PASSKEY',
    findings.proposal_id AS proposal_id,
    findings.finding_type AS use_case_label WITH SYNONYMS = ('finding', 'issue', 'use case') COMMENT = 'Ownerless access, Stale leaver access, Weak authentication, Excessive access, or Poor descriptions',
    findings.finding_object AS object_name COMMENT = 'The entitlement, identity, or assignment the finding is about',
    findings.evidence AS evidence COMMENT = 'Why the finding was raised',
    findings.current_value AS current_value,
    findings.proposed_value AS proposed_value COMMENT = 'The recommended remediation',
    findings.accountable_owner AS owner_name WITH SYNONYMS = ('owner', 'reviewer') COMMENT = 'Who must decide the finding',
    findings.severity AS severity COMMENT = 'CRITICAL, HIGH, MEDIUM, or LOW',
    findings.sla_due_on AS sla_due_on,
    findings.sla_state AS sla_state COMMENT = 'DUE or OVERDUE as of the demonstration date 2026-12-01',
    findings.decision_status AS effective_status COMMENT = 'OPEN, ACCEPT, EDIT, REJECT, or ESCALATE'
  )
  METRICS (
    people.identity_count AS COUNT(DISTINCT people.identity_id) COMMENT = 'Number of identities',
    access.assignment_count AS COUNT(access.assignment_id) COMMENT = 'Number of access assignments',
    findings.finding_count AS COUNT(findings.proposal_id) COMMENT = 'Number of findings',
    findings.open_finding_count AS COUNT_IF(findings.effective_status = 'OPEN') COMMENT = 'Findings without a decision',
    findings.overdue_finding_count AS COUNT_IF(findings.sla_state = 'OVERDUE') COMMENT = 'Findings past their SLA due date'
  )
  COMMENT = 'Identity governance hygiene: identities, access, authentication, and remediation findings (synthetic data)';

CREATE OR REPLACE AGENT IDENTITY_GOVERNANCE_AGENT
  COMMENT = 'Identity Agent for the identity governance hygiene pack (synthetic data)'
  PROFILE = '{"display_name": "Identity Agent"}'
  FROM SPECIFICATION
  $$
  models:
    orchestration: auto
  orchestration:
    budget:
      seconds: 60
      tokens: 16000
  instructions:
    system: >
      You help identity governance reviewers at a fictional company understand access risk and decide
      remediation findings. All data is synthetic. The demonstration date is 2026-12-01.
    orchestration: >
      Use IdentityAnalyst once to answer with data. When a question names a person, filter on display_name.
      For "what should I review first", order open findings by severity (CRITICAL, HIGH, MEDIUM, LOW) then sla_due_on.
      Never invent findings, people, or access that the data does not contain.
    response: >
      Be concise. Lead with the answer in one or two sentences, then a short table if useful.
      Name the finding types and severities you relied on. Recommend, never decide: a human records the decision.
      End with: "Synthetic data, illustrative only."
  tools:
    - tool_spec:
        type: "cortex_analyst_text_to_sql"
        name: "IdentityAnalyst"
        description: "Answers questions with SQL over identities, their access assignments, sign-in methods, and identity hygiene findings with severity, SLA, owner, and decision status."
  tool_resources:
    IdentityAnalyst:
      semantic_view: "IDENTITY_GOVERNANCE_HYGIENE_DB.CORE.IDENTITY_GOVERNANCE_SV"
      execution_environment:
        type: "warehouse"
        warehouse: "IDENTITY_GOVERNANCE_HYGIENE_WH"
  $$;

-- -----------------------------------------------------------------------------
-- Part 5. Least-privilege grants for the runtime role (granted by SYSADMIN, the owner)
-- -----------------------------------------------------------------------------
GRANT USAGE ON WAREHOUSE IDENTITY_GOVERNANCE_HYGIENE_WH TO ROLE IDENTITY_GOVERNANCE_HYGIENE_RUNTIME;
GRANT USAGE ON DATABASE IDENTITY_GOVERNANCE_HYGIENE_DB TO ROLE IDENTITY_GOVERNANCE_HYGIENE_RUNTIME;
GRANT USAGE ON SCHEMA IDENTITY_GOVERNANCE_HYGIENE_DB.CORE TO ROLE IDENTITY_GOVERNANCE_HYGIENE_RUNTIME;
GRANT USAGE ON SCHEMA IDENTITY_GOVERNANCE_HYGIENE_DB.AUDIT TO ROLE IDENTITY_GOVERNANCE_HYGIENE_RUNTIME;
GRANT SELECT ON ALL TABLES IN SCHEMA IDENTITY_GOVERNANCE_HYGIENE_DB.CORE TO ROLE IDENTITY_GOVERNANCE_HYGIENE_RUNTIME;
GRANT SELECT ON ALL VIEWS IN SCHEMA IDENTITY_GOVERNANCE_HYGIENE_DB.CORE TO ROLE IDENTITY_GOVERNANCE_HYGIENE_RUNTIME;
GRANT SELECT, INSERT ON TABLE IDENTITY_GOVERNANCE_HYGIENE_DB.AUDIT.REMEDIATION_DECISIONS TO ROLE IDENTITY_GOVERNANCE_HYGIENE_RUNTIME;
GRANT SELECT ON SEMANTIC VIEW IDENTITY_GOVERNANCE_HYGIENE_DB.CORE.IDENTITY_GOVERNANCE_SV TO ROLE IDENTITY_GOVERNANCE_HYGIENE_RUNTIME;
GRANT USAGE ON AGENT IDENTITY_GOVERNANCE_HYGIENE_DB.CORE.IDENTITY_GOVERNANCE_AGENT TO ROLE IDENTITY_GOVERNANCE_HYGIENE_RUNTIME;

-- -----------------------------------------------------------------------------
-- Quick checks (expected values are in data/evidence-manifest.json)
-- -----------------------------------------------------------------------------
SELECT (SELECT COUNT(*) FROM IDENTITIES) AS identities, (SELECT COUNT(*) FROM ASSIGNMENTS) AS assignments, (SELECT COUNT(*) FROM REMEDIATION_PROPOSALS) AS proposals;
SELECT use_case, findings, open_count FROM USE_CASE_SUMMARY ORDER BY use_case;
SHOW AGENTS IN SCHEMA IDENTITY_GOVERNANCE_HYGIENE_DB.CORE;

-- [snow-packs:tracking]
ALTER SESSION UNSET QUERY_TAG;
-- [/snow-packs:tracking]
