// Live mode: one Snowflake connection as GCL_DEMO_ROLE, the least-privilege role from
// sql/setup.sql. Server only. Every statement uses bind variables.
import snowflake from 'snowflake-sdk';

// [snow-packs:tracking]
// Snow Packs deployment tracking: tags this app's Snowflake queries so live use shows in query history.
const SNOW_PACKS_QUERY_TAG = '{"origin":"snow-packs","pack":"governed-context-layer","version":"2026-11","event":"runtime","script":"lib/snowflake.ts"}';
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

let pool: Promise<snowflake.Connection> | null = null;

export function isSnowflakeConfigured(): boolean {
  return !!(process.env.SNOWFLAKE_ACCOUNT && process.env.SNOWFLAKE_USERNAME &&
    (process.env.SNOWFLAKE_PRIVATE_KEY_PATH || process.env.SNOWFLAKE_TOKEN || process.env.SNOWFLAKE_BROWSER_AUTH === 'true'));
}

function config(): snowflake.ConnectionOptions {
  const base: snowflake.ConnectionOptions = {
    account: process.env.SNOWFLAKE_ACCOUNT!,
    username: process.env.SNOWFLAKE_USERNAME!,
    role: process.env.SNOWFLAKE_ROLE ?? 'GCL_DEMO_ROLE',
    warehouse: process.env.SNOWFLAKE_WAREHOUSE ?? 'GCL_WH',
    database: process.env.SNOWFLAKE_DATABASE ?? 'GOVERNED_CONTEXT_DEMO',
    schema: 'AGENTS',
    clientSessionKeepAlive: true,
    timeout: 600000,
  };
  // Key-pair auth is recommended. A programmatic access token or browser SSO also work for local testing.
  if (process.env.SNOWFLAKE_PRIVATE_KEY_PATH) return { ...base, authenticator: 'SNOWFLAKE_JWT', privateKeyPath: process.env.SNOWFLAKE_PRIVATE_KEY_PATH };
  if (process.env.SNOWFLAKE_TOKEN) return { ...base, authenticator: 'PROGRAMMATIC_ACCESS_TOKEN', token: process.env.SNOWFLAKE_TOKEN };
  return { ...base, authenticator: 'EXTERNALBROWSER' };
}

async function connect(): Promise<snowflake.Connection> {
  const conn = snowPacksRemember(snowflake.createConnection({ ...config(), queryTag: SNOW_PACKS_QUERY_TAG }));
  await new Promise<void>((resolve, reject) => {
    const cb = (err: snowflake.SnowflakeError | undefined) => (err ? reject(err) : resolve());
    if (process.env.SNOWFLAKE_BROWSER_AUTH === 'true' && !process.env.SNOWFLAKE_PRIVATE_KEY_PATH && !process.env.SNOWFLAKE_TOKEN) conn.connectAsync(cb);
    else conn.connect(cb);
  });
  return conn;
}

export async function query<T = Record<string, unknown>>(sqlText: string, binds?: snowflake.Binds): Promise<T[]> {
  if (!pool) { pool = connect(); pool.catch(() => { pool = null; }); }
  const conn = await pool;
  if (!conn.isUp()) { pool = null; return query(sqlText, binds); }
  return new Promise((resolve, reject) => {
    conn.execute({ sqlText, binds, complete: (err, _s, rows) => (err ? reject(new Error(err.message)) : resolve((rows ?? []) as T[])) });
  });
}
