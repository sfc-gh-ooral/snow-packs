// Records real Identity Agent answers for Sample mode, from a live run of sql/setup.sql, so Sample
// shows what the live agent returns on the same synthetic data. Sample mode replays these answers with
// a "Sample AI response" label. Needs the .env.local Live-mode settings.
//
//   npm run export-sample        # writes lib/sample/agent-answers.json
import { readFileSync, writeFileSync } from 'node:fs';
import snowflake from 'snowflake-sdk';

for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) process.env[m[1]] ??= m[2];
}
snowflake.configure({ logLevel: 'ERROR' });

const AGENT = process.env.SNOWFLAKE_AGENT_NAME ?? 'IDENTITY_GOVERNANCE_HYGIENE_DB.CORE.IDENTITY_GOVERNANCE_AGENT';
const auth = process.env.SNOWFLAKE_PRIVATE_KEY_PATH
  ? { authenticator: 'SNOWFLAKE_JWT', privateKeyPath: process.env.SNOWFLAKE_PRIVATE_KEY_PATH }
  : { authenticator: 'PROGRAMMATIC_ACCESS_TOKEN', token: process.env.SNOWFLAKE_TOKEN };
const conn = snowflake.createConnection({
  account: process.env.SNOWFLAKE_ACCOUNT, username: process.env.SNOWFLAKE_USERNAME, ...auth,
  role: process.env.SNOWFLAKE_ROLE ?? 'IDENTITY_GOVERNANCE_HYGIENE_RUNTIME',
  warehouse: process.env.SNOWFLAKE_WAREHOUSE ?? 'IDENTITY_GOVERNANCE_HYGIENE_WH',
  database: 'IDENTITY_GOVERNANCE_HYGIENE_DB', schema: 'CORE',
});
await new Promise((resolve, reject) => conn.connect((e) => (e ? reject(e) : resolve())));
const q = (sqlText, binds = []) => new Promise((resolve, reject) => conn.execute({ sqlText, binds, complete: (e, _s, rows) => (e ? reject(e) : resolve(rows)) }));

// Same parsing as lib/live-data.ts (parseAgentResponse), kept dependency-free for a plain node script.
function parse(response) {
  const content = response.content ?? [];
  const text = content.filter((c) => c.type === 'text').map((c) => String(c.text)).join('\n').trim();
  const uses = content.filter((c) => c.type === 'tool_use').map((c) => c.tool_use ?? {});
  const tools = [...new Set(uses.map((u) => String(u.name ?? '')).filter((n) => n && !/^(system_|data_to_chart$|server_skill$)/.test(n)))];
  const sqlUse = [...uses].reverse().find((u) => u.input?.sql);
  const last = content.filter((c) => c.type === 'table' && c.table).map((c) => c.table).at(-1);
  let table = null;
  if (last) {
    const rowType = last.result_set?.resultSetMetaData?.rowType ?? [];
    const numeric = rowType.map((c) => /fixed|real|number|float/i.test(String(c.type ?? '')));
    table = { columns: rowType.map((c) => String(c.name)), rows: (last.result_set?.data ?? []).slice(0, 200).map((r) => r.map((v, i) => (v == null ? null : numeric[i] ? Number(v) : String(v)))) };
  }
  return { text: text || '(The agent returned no text.)', sql: sqlUse ? String(sqlUse.input.sql) : null, table, tools };
}

const [user] = await q('SELECT CURRENT_USER() AS U');
const [featured] = await q('SELECT identity_id, display_name FROM IDENTITY_SUMMARY ORDER BY finding_count DESC, display_name LIMIT 1');
const templates = JSON.parse(readFileSync('lib/sample/agent-questions.json', 'utf8'));
const answers = [];
for (const template of templates) {
  const question = template.replace('{name}', featured.DISPLAY_NAME);
  const body = JSON.stringify({ messages: [{ role: 'user', content: [{ type: 'text', text: question }] }] });
  const t0 = Date.now();
  const [row] = await q('SELECT SNOWFLAKE.CORTEX.DATA_AGENT_RUN(?, ?, TRUE)::VARCHAR AS R', [AGENT, body]);
  const latency_ms = Date.now() - t0;
  const parsed = parse(JSON.parse(row.R));
  answers.push({ question, latency_ms, ...parsed });
  console.log(`${(latency_ms / 1000).toFixed(1)}s  ${question}  tools=${parsed.tools.join(',')} rows=${parsed.table?.rows.length ?? 0}`);
}
const out = { agent: AGENT, identity_id: featured.IDENTITY_ID, recorded_at: new Date().toISOString().slice(0, 10), answers };
// Never ship the account's user name in the sample.
writeFileSync('lib/sample/agent-answers.json', `${JSON.stringify(out, null, 2).replaceAll(user.U, 'SAMPLE_REVIEWER')}\n`);
console.log('wrote lib/sample/agent-answers.json');
process.exit(0);
