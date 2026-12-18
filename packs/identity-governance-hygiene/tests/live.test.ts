// Live mode: the SQL lifecycle, the agent response parser, actionable errors, and the API boundary.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { POST } from '@/app/api/data/route';
import { liveErrorDetail, parseAgentResponse } from '@/lib/live-data';
// @ts-expect-error plain ESM script without type declarations
import { TABLES } from '../scripts/generate-data.mjs';

const SETUP = readFileSync('sql/setup.sql', 'utf8');
const CLEANUP = readFileSync('sql/cleanup.sql', 'utf8');

describe('sql/setup.sql and sql/cleanup.sql', () => {
  it('selects an admin role and records the installer before creating anything', () => {
    const statements = SETUP.split('\n').filter((line) => line.trim() && !line.startsWith('--'));
    expect(statements.slice(0, 2)).toEqual(['USE ROLE ACCOUNTADMIN;', 'SET INSTALLER = CURRENT_USER();']);
  });

  it('loads every generated CSV from the Git repository stage with matching columns', () => {
    expect(SETUP).toContain('CREATE OR REPLACE GIT REPOSITORY IDENTITY_GOVERNANCE_HYGIENE_REPO');
    expect(SETUP).toContain('COPY FILES INTO @IDENTITY_DATA FROM @IDENTITY_GOVERNANCE_HYGIENE_REPO/branches/main/data/csv/;');
    for (const [table, columns] of Object.entries(TABLES as Record<string, string[]>)) {
      expect(SETUP).toContain(`COPY INTO ${table.toUpperCase()}`);
      const ddl = SETUP.match(new RegExp(`CREATE OR REPLACE TABLE ${table.toUpperCase()} \\(([\\s\\S]*?)\\)\\s*COMMENT`))![1];
      expect(ddl.replace(/\(\d+,\s*\d+\)/g, '').split(',').map((part) => part.trim().split(/\s+/)[0])).toEqual(columns);
    }
  });

  it('creates the agent and grants least privilege to the runtime role and the installer', () => {
    for (const token of [
      'GRANT DATABASE ROLE SNOWFLAKE.CORTEX_USER TO ROLE IDENTITY_GOVERNANCE_HYGIENE_RUNTIME;',
      'CREATE OR REPLACE SEMANTIC VIEW IDENTITY_GOVERNANCE_SV',
      'CREATE OR REPLACE AGENT IDENTITY_GOVERNANCE_AGENT',
      'GRANT USAGE ON AGENT IDENTITY_GOVERNANCE_HYGIENE_DB.CORE.IDENTITY_GOVERNANCE_AGENT TO ROLE IDENTITY_GOVERNANCE_HYGIENE_RUNTIME;',
      'GRANT SELECT, INSERT ON TABLE IDENTITY_GOVERNANCE_HYGIENE_DB.AUDIT.REMEDIATION_DECISIONS TO ROLE IDENTITY_GOVERNANCE_HYGIENE_RUNTIME;',
      'GRANT ROLE IDENTITY_GOVERNANCE_HYGIENE_RUNTIME TO USER IDENTIFIER($INSTALLER);',
      "COUNT_IF(effective_status IN ('ACCEPT', 'EDIT')) AS accepted_count",
      'RESETS the demo',
    ]) expect(SETUP).toContain(token);
  });

  it('cleanup removes every top-level object setup creates', () => {
    for (const statement of ['DROP DATABASE IF EXISTS IDENTITY_GOVERNANCE_HYGIENE_DB;', 'DROP WAREHOUSE IF EXISTS IDENTITY_GOVERNANCE_HYGIENE_WH;', 'DROP INTEGRATION IF EXISTS IDENTITY_GOVERNANCE_HYGIENE_GIT_API;', 'DROP ROLE IF EXISTS IDENTITY_GOVERNANCE_HYGIENE_RUNTIME;']) expect(CLEANUP).toContain(statement);
  });
});

describe('one decision per finding', () => {
  it('counts the first recorded decision and writes with a conditional MERGE', () => {
    expect(SETUP).toMatch(/PARTITION BY d\.proposal_id ORDER BY d\.decided_at, d\.decision_id\) AS rn/);
    const live = readFileSync('lib/live-data.ts', 'utf8');
    expect(live).toMatch(/MERGE INTO \$\{DB\}\.AUDIT\.REMEDIATION_DECISIONS[\s\S]*WHEN NOT MATCHED THEN INSERT/);
    expect(live).not.toMatch(/INSERT INTO \$\{DB\}\.AUDIT\.REMEDIATION_DECISIONS/);
  });
});

describe('lib/live-data.ts', () => {
  it('parses agent text, generated SQL, the result table, and visible tools', () => {
    const parsed = parseAgentResponse({ content: [
      { type: 'tool_use', tool_use: { name: 'IdentityAnalyst', input: {} } },
      { type: 'tool_use', tool_use: { name: 'system_execute_sql', input: { sql: 'SELECT 1' } } },
      { type: 'text', text: 'Start with PROP-0001.' },
      { type: 'table', table: { result_set: { resultSetMetaData: { rowType: [{ name: 'PROPOSAL_ID', type: 'text' }, { name: 'CONFIDENCE', type: 'fixed' }] }, data: [['PROP-0001', '0.91'], ['PROP-0002', null]] } } },
    ] });
    expect(parsed).toEqual({ text: 'Start with PROP-0001.', sql: 'SELECT 1', tools: ['IdentityAnalyst'], table: { columns: ['PROPOSAL_ID', 'CONFIDENCE'], rows: [['PROP-0001', 0.91], ['PROP-0002', null]] } });
    expect(parseAgentResponse({ content: [] }).text).toBeTruthy();
  });

  it('turns Snowflake errors into next steps without echoing server text', () => {
    expect(liveErrorDetail(new Error("Object 'X' does not exist or not authorized."))).toContain('sql/setup.sql');
    expect(liveErrorDetail(new Error('JWT token is invalid.'))).toContain('RSA_PUBLIC_KEY_2');
    const other = liveErrorDetail(Object.assign(new Error('internal secret-ish detail'), { code: '100038' }));
    expect(other).not.toContain('secret');
    expect(other).toContain('100038');
  });
});

describe('/api/data route', () => {
  const call = (body: unknown, headers: Record<string, string> = {}) => POST(new Request('http://localhost/api/data', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }));

  it('returns 400, not 500, for a body that is not JSON', async () => {
    const response = await POST(new Request('http://localhost/api/data', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{not json' }));
    expect(response.status).toBe(400);
  });

  it('rejects unknown operations and invalid arguments', async () => {
    expect((await call({ op: 'drop', args: [] })).status).toBe(400);
    expect((await call({ op: 'identity', args: ["ID-0001'; DROP TABLE x"] })).status).toBe(400);
    expect((await call({ op: 'queue', args: ['NOT_A_QUEUE'] })).status).toBe(400);
    expect((await call({ op: 'ask', args: ['x'.repeat(501)] })).status).toBe(400);
    expect((await call({ op: 'decide', args: [{ proposal_id: 'PROP-0001', decision: 'DELETE', request_id: 'request-0001', expected_status: 'OPEN' }] })).status).toBe(400);
  });

  it('serves Sample data when Snowflake is not configured', async () => {
    const response = await call({ op: 'status', args: [] });
    expect(response.status).toBe(200);
    expect((await response.json()).active_mode).toBe('sample');
  });
});

describe('public safety', () => {
  // Git-ignored local files (.env.local, build output) are never published, so they aren't scanned.
  const skip = new Set(['node_modules', '.next', 'out', '.git', 'docs/try', '.api-parked', '.env.local', 'next-env.d.ts']);
  const forbidden = ['state ' + 'street', 'g' + 'cohen', 'sfs' + 'enorthamerica', 'snow' + 'house', 'mmc' + '05743', 'uc' + '-160346', 'BEGIN PRIVATE' + ' KEY'];
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (skip.has(path) || skip.has(name)) continue;
      if (statSync(path).isDirectory()) walk(path); else if (!/\.(gz|png|jpg|jpeg|webp|ico|woff2?)$/.test(name) && name !== 'package-lock.json') files.push(path);
    }
  };
  walk('.');

  it('has no customer names, account identifiers, user names, or keys in tracked sources', () => {
    expect(files.length).toBeGreaterThan(20);
    for (const file of files) {
      const text = readFileSync(file, 'utf8').toLowerCase();
      // The pack's own GitHub owner appears only in repository URLs.
      const owner = 'sfc-gh-' + 'gco' + 'hen';
      const scrubbed = text.replaceAll(`github.com/${owner}`, '').replaceAll(`${owner}.github.io`, '').replaceAll(`@${owner}`, '');
      for (const token of forbidden) expect(scrubbed.includes(token.toLowerCase()), `${token} found in ${file}`).toBe(false);
    }
  });

  it('keeps credentials out of the repository', () => {
    expect(files.some((file) => /\.p8$|\.env\.local$/.test(file))).toBe(false);
    expect(readFileSync('.gitignore', 'utf8')).toMatch(/\.env\*\.local/);
  });
});
