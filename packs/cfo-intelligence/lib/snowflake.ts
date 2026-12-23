// Live mode: one small Snowflake connection pool per persona role. Server only.
// Every statement uses bind variables; nothing user-supplied is concatenated into SQL.
import snowflake from 'snowflake-sdk';
import { type Persona, PERSONAS } from '@/lib/types';

// [snow-packs:tracking]
// Snow Packs deployment tracking: tags this app's Snowflake queries so live use shows in query history.
const SNOW_PACKS_QUERY_TAG = '{"origin":"snow-packs","pack":"cfo-intelligence","version":"2026-12","event":"runtime","script":"lib/snowflake.ts"}';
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

export const DATABASE = process.env.SNOWFLAKE_DATABASE ?? 'CFO_INTEL';
export const COMPLETE_MODEL = process.env.SNOWFLAKE_COMPLETE_MODEL ?? 'claude-sonnet-4-5';

export function isSnowflakeConfigured(): boolean {
  return !!(process.env.SNOWFLAKE_ACCOUNT && process.env.SNOWFLAKE_USERNAME &&
    (process.env.SNOWFLAKE_PRIVATE_KEY_PATH || process.env.SNOWFLAKE_TOKEN));
}

function options(persona: Persona): snowflake.ConnectionOptions {
  const role = PERSONAS.find((p) => p.key === persona)!.role;
  const base: snowflake.ConnectionOptions = {
    account: process.env.SNOWFLAKE_ACCOUNT!,
    username: process.env.SNOWFLAKE_USERNAME!,
    role,
    warehouse: process.env.SNOWFLAKE_WAREHOUSE ?? 'CFO_INTEL_WH',
    database: DATABASE,
    schema: 'APP',
    clientSessionKeepAlive: true,
  };
  if (process.env.SNOWFLAKE_PRIVATE_KEY_PATH) return { ...base, authenticator: 'SNOWFLAKE_JWT', privateKeyPath: process.env.SNOWFLAKE_PRIVATE_KEY_PATH };
  return { ...base, authenticator: 'PROGRAMMATIC_ACCESS_TOKEN', token: process.env.SNOWFLAKE_TOKEN };
}

type Pool = ReturnType<typeof snowflake.createPool>;
const g = globalThis as unknown as { __cfoPools?: Partial<Record<Persona, Pool>> };
function pool(persona: Persona): Pool {
  g.__cfoPools ??= {};
  g.__cfoPools[persona] ??= snowPacksRemember(snowflake.createPool({ ...options(persona), queryTag: SNOW_PACKS_QUERY_TAG }, { max: 4, min: 0, evictionRunIntervalMillis: 60_000, idleTimeoutMillis: 600_000 }));
  return g.__cfoPools[persona]!;
}

function exec<T>(conn: snowflake.Connection, sqlText: string, binds?: snowflake.Binds): Promise<T[]> {
  return new Promise((resolve, reject) => {
    conn.execute({ sqlText, binds, complete: (err, _s, rows) => (err ? reject(new Error(err.message)) : resolve((rows ?? []) as T[])) });
  });
}
const prepared = new WeakSet<snowflake.Connection>();

/** Runs one statement as the persona's role only (secondary roles off), so the row access policy applies. */
export async function query<T = Record<string, unknown>>(persona: Persona, sqlText: string, binds?: snowflake.Binds): Promise<T[]> {
  return pool(persona).use(async (conn) => {
    if (!prepared.has(conn)) { await exec(conn, 'USE SECONDARY ROLES NONE'); prepared.add(conn); }
    return exec<T>(conn, sqlText, binds);
  });
}
