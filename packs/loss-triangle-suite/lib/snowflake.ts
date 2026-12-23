import snowflake from 'snowflake-sdk';

// [snow-packs:tracking]
// Snow Packs deployment tracking: tags this app's Snowflake queries so live use shows in query history.
const SNOW_PACKS_QUERY_TAG = '{"origin":"snow-packs","pack":"loss-triangle-suite","version":"2026-11","event":"runtime","script":"lib/snowflake.ts"}';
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

let connectionPool: snowflake.Connection | null = null;

function getConnectionConfig(): snowflake.ConnectionOptions {
  const account = process.env.SNOWFLAKE_ACCOUNT;
  const username = process.env.SNOWFLAKE_USERNAME;
  const database = process.env.SNOWFLAKE_DATABASE;
  const schema = process.env.SNOWFLAKE_SCHEMA ?? 'LOSS_TRIANGLES';
  const warehouse = process.env.SNOWFLAKE_WAREHOUSE;
  const role = process.env.SNOWFLAKE_ROLE ?? 'LOSS_TRIANGLE_ROLE';

  if (!account || !username || !database || !warehouse) {
    throw new Error(
      'Missing required Snowflake environment variables. ' +
      'Set SNOWFLAKE_ACCOUNT, SNOWFLAKE_USERNAME, SNOWFLAKE_DATABASE, and SNOWFLAKE_WAREHOUSE.'
    );
  }

  const base: snowflake.ConnectionOptions = {
    account,
    username,
    database,
    schema,
    warehouse,
    role,
  };

  // Auth priority: PAT (OAuth token) > external browser SSO > key-pair > password
  const token = process.env.SNOWFLAKE_TOKEN;
  const privateKeyPath = process.env.SNOWFLAKE_PRIVATE_KEY_PATH;
  const password = process.env.SNOWFLAKE_PASSWORD;
  const useBrowserAuth = process.env.SNOWFLAKE_BROWSER_AUTH === 'true';

  if (token) {
    return { ...base, authenticator: 'OAUTH', token };
  } else if (useBrowserAuth) {
    return { ...base, authenticator: 'EXTERNALBROWSER' };
  } else if (privateKeyPath) {
    return { ...base, authenticator: 'SNOWFLAKE_JWT', privateKeyPath };
  } else if (password) {
    return { ...base, password };
  }

  throw new Error('Set SNOWFLAKE_TOKEN, SNOWFLAKE_BROWSER_AUTH=true, SNOWFLAKE_PRIVATE_KEY_PATH, or SNOWFLAKE_PASSWORD.');
}

async function getConnection(): Promise<snowflake.Connection> {
  if (connectionPool && connectionPool.isUp()) {
    return connectionPool;
  }

  const config = getConnectionConfig();
  const conn = snowPacksRemember(snowflake.createConnection({ ...config, queryTag: SNOW_PACKS_QUERY_TAG }));

  return new Promise((resolve, reject) => {
    conn.connect((err) => {
      if (err) {
        reject(new Error(`Snowflake connection failed: ${err.message}`));
      } else {
        connectionPool = conn;
        resolve(conn);
      }
    });
  });
}

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
}

export async function executeQuery<T = Record<string, unknown>>(
  sql: string,
  binds?: snowflake.Binds,
): Promise<QueryResult<T>> {
  const conn = await getConnection();

  return new Promise((resolve, reject) => {
    conn.execute({
      sqlText: sql,
      binds,
      complete: (err, _stmt, rows) => {
        if (err) {
          reject(new Error(`Query failed: ${err.message}`));
        } else {
          resolve({ rows: (rows ?? []) as T[] });
        }
      },
    });
  });
}

export function isSnowflakeConfigured(): boolean {
  return !!(
    process.env.SNOWFLAKE_ACCOUNT &&
    process.env.SNOWFLAKE_USERNAME &&
    process.env.SNOWFLAKE_DATABASE &&
    process.env.SNOWFLAKE_WAREHOUSE &&
    (process.env.SNOWFLAKE_TOKEN || process.env.SNOWFLAKE_BROWSER_AUTH === 'true' || process.env.SNOWFLAKE_PRIVATE_KEY_PATH || process.env.SNOWFLAKE_PASSWORD)
  );
}

// Live-mode error response. Routes never substitute sample data; the UI shows this message.
export function liveError(error: unknown, status = 500) {
  const message = error instanceof Error ? error.message : String(error);
  return Response.json({ error: message }, { status });
}

export function notConfigured() {
  return liveError('No Snowflake connection is configured. Copy .env.example to .env.local and restart.', 503);
}

// Fully qualified agent name from .env.local, validated so it can be inlined safely in SQL.
export function agentName(): string {
  const name = process.env.SNOWFLAKE_AGENT_NAME ?? 'LOSS_TRIANGLE_EXAMPLE.LOSS_TRIANGLES.LOSS_TRIANGLE_AGENT';
  if (!/^[A-Za-z_][A-Za-z0-9_$]*(\.[A-Za-z_][A-Za-z0-9_$]*){0,2}$/.test(name)) {
    throw new Error('SNOWFLAKE_AGENT_NAME must be a plain identifier such as DB.SCHEMA.AGENT.');
  }
  return name;
}

export const COMPLETE_MODEL = process.env.SNOWFLAKE_COMPLETE_MODEL ?? 'claude-sonnet-4-5';
