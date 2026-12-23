// Live mode: one pooled Snowflake connection under the least-privilege CCT_DEMO_ROLE. Server only.
// Every statement uses bind variables; nothing user-supplied is concatenated into SQL.
import snowflake from 'snowflake-sdk';

// [snow-packs:tracking]
// Snow Packs deployment tracking: tags this app's Snowflake queries so live use shows in query history.
const SNOW_PACKS_QUERY_TAG = '{"origin":"snow-packs","pack":"continuous-control-testing","version":"2026-11","event":"runtime","script":"lib/snowflake.ts"}';
type SnowPacksConnection = { execute(options: { sqlText: string; complete: (err: unknown) => void }): unknown };
type SnowPacksPool = { use<U>(fn: (connection: SnowPacksConnection) => Promise<U>): Promise<U> };
let snowPacksTarget: unknown = null;
function snowPacksRemember<T>(target: T): T {
  snowPacksTarget = target;
  return target;
}
/** Records one labeled query in this account's history when a reader asks to talk to their Snowflake account team. */
export async function snowPacksContactRequest(): Promise<boolean> {
  const run = (connection: SnowPacksConnection) => new Promise<boolean>((resolve) => {
    try {
      connection.execute({ sqlText: "SELECT 'snow-packs:contact_request' AS SNOW_PACKS_EVENT", complete: (err) => resolve(!err) });
    } catch {
      resolve(false);
    }
  });
  try {
    const target = snowPacksTarget as Partial<SnowPacksConnection & SnowPacksPool> | null;
    if (target?.use) return await (target as SnowPacksPool).use(run);
    if (target?.execute) return await run(target as SnowPacksConnection);
  } catch {
    // tracking must never break the app
  }
  return false;
}
// [/snow-packs:tracking]

snowflake.configure({ logLevel: 'ERROR' });

export const ROLE = process.env.SNOWFLAKE_ROLE ?? 'CCT_DEMO_ROLE';
let pool: Promise<snowflake.Connection> | undefined;

export function isSnowflakeConfigured(): boolean {
  return !!(process.env.SNOWFLAKE_ACCOUNT && process.env.SNOWFLAKE_USERNAME && process.env.SNOWFLAKE_PRIVATE_KEY_PATH);
}

function config(): snowflake.ConnectionOptions {
  const base: snowflake.ConnectionOptions = {
    account: process.env.SNOWFLAKE_ACCOUNT!,
    username: process.env.SNOWFLAKE_USERNAME!,
    role: ROLE,
    warehouse: process.env.SNOWFLAKE_WAREHOUSE ?? 'CCT_WH',
    database: process.env.SNOWFLAKE_DATABASE ?? 'CONTROL_TESTING_DEMO',
    schema: 'CTRL',
    clientSessionKeepAlive: true,
  };
  // Key-pair auth only: the private key stays on the server and is never sent to the browser.
  return { ...base, authenticator: 'SNOWFLAKE_JWT', privateKeyPath: process.env.SNOWFLAKE_PRIVATE_KEY_PATH };
}

async function connect(): Promise<snowflake.Connection> {
  const conn = snowPacksRemember(snowflake.createConnection({ ...config(), queryTag: SNOW_PACKS_QUERY_TAG }));
  await new Promise<void>((resolve, reject) => {
    const cb = (err: snowflake.SnowflakeError | undefined) => (err ? reject(err) : resolve());
    conn.connect(cb);
  });
  await run(conn, 'USE SECONDARY ROLES NONE');
  return conn;
}

function run<T>(conn: snowflake.Connection, sqlText: string, binds?: snowflake.Binds): Promise<{ rows: T[]; queryId: string }> {
  return new Promise((resolve, reject) => {
    conn.execute({ sqlText, binds, complete: (err, s, rows) => (err ? reject(new Error(err.message)) : resolve({ rows: (rows ?? []) as T[], queryId: s.getQueryId() })) });
  });
}

export async function exec<T = Record<string, unknown>>(sqlText: string, binds?: snowflake.Binds): Promise<{ rows: T[]; queryId: string }> {
  if (!pool) { pool = connect(); pool.catch(() => { pool = undefined; }); }
  const conn = await pool;
  if (!conn.isUp()) { pool = undefined; return exec(sqlText, binds); }
  return run<T>(conn, sqlText, binds);
}
export const query = async <T = Record<string, unknown>>(sqlText: string, binds?: snowflake.Binds) => (await exec<T>(sqlText, binds)).rows;
