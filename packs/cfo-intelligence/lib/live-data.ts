// Live mode: every screen's data from the CFO_INTEL.APP views, queried as the persona's role so the
// entity row access policy decides what each reader sees. Server only.
import { buildFacts, checkFigures, commentaryPrompt } from '@/lib/facts';
import { COMPLETE_MODEL, DATABASE, query } from '@/lib/snowflake';
import { type Answer, type CcRow, type Commentary, type Consolidated, type Entity, type EntityDetail, type ForecastRun, type IcRow,
  type NiiRow, type Outlook, type OutlookRow, type Persona, type PeriodKey, type PlCell, period, type TrendPoint, type Variance, type VarRow } from '@/lib/types';

const DB = DATABASE;
const ENTITY_ORDER = ['MFG-US', 'MFG-UK', 'MFG-EU', 'MFG-CA', 'MFG-SS', 'ELIM'];
const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? ''));
const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const range = (p: PeriodKey) => [period(p).from, period(p).to];

async function entities(persona: Persona): Promise<Entity[]> {
  const rows = await query<Entity>(persona, `SELECT ENTITY_ID, ANY_VALUE(ENTITY_NAME) AS ENTITY_NAME, ANY_VALUE(CURRENCY) AS CURRENCY
    FROM ${DB}.APP.PL_LINES GROUP BY ENTITY_ID`);
  return rows.sort((a, b) => ENTITY_ORDER.indexOf(a.ENTITY_ID) - ENTITY_ORDER.indexOf(b.ENTITY_ID));
}

export async function consolidated(persona: Persona, p: PeriodKey): Promise<Consolidated> {
  const t0 = Date.now();
  const [from, to] = range(p);
  const [ents, pl, trend, bs, ic] = await Promise.all([
    entities(persona),
    query<PlCell>(persona, `SELECT REPORT_LINE, ENTITY_ID, SUM(ACTUAL_SIGNED_USD) AS ACTUAL, SUM(BUDGET_SIGNED_USD) AS BUDGET,
        SUM(SIGN * ACTUAL_USD_CC) AS ACTUAL_CC FROM ${DB}.APP.PL_LINES WHERE MONTH BETWEEN ? AND ?
        GROUP BY REPORT_LINE, ENTITY_ID ORDER BY REPORT_LINE, ENTITY_ID`, [from, to]),
    query<TrendPoint>(persona, `SELECT MONTH, SUM(ACTUAL_SIGNED_USD) AS ACTUAL, SUM(BUDGET_SIGNED_USD) AS BUDGET
        FROM ${DB}.APP.PL_LINES GROUP BY MONTH ORDER BY MONTH`),
    query<Consolidated['bs'][number]>(persona, `SELECT REPORT_LINE, ACCOUNT, ANY_VALUE(ACCOUNT_NAME) AS ACCOUNT_NAME, ENTITY_ID, SUM(AMOUNT_USD) AS AMOUNT
        FROM ${DB}.APP.BS_LINES WHERE MONTH = ? GROUP BY REPORT_LINE, ACCOUNT, ENTITY_ID ORDER BY ACCOUNT, ENTITY_ID`, [to]),
    query<IcRow>(persona, `SELECT MONTH, SELLER_NAME, BUYER_NAME, DOCUMENT_ID, NOTE, SELLER_AMOUNT, BUYER_AMOUNT, MATCHED_AMOUNT, DIFFERENCE, STATUS
        FROM ${DB}.APP.IC_MATCHES WHERE MONTH BETWEEN ? AND ? ORDER BY MONTH, DOCUMENT_ID`, [from, to]),
  ]);
  return {
    period: p, persona, entities: ents,
    pl: pl.map((r) => ({ ...r, ACTUAL: num(r.ACTUAL), BUDGET: num(r.BUDGET), ACTUAL_CC: num(r.ACTUAL_CC) })),
    trend: trend.map((r) => ({ MONTH: day(r.MONTH), ACTUAL: num(r.ACTUAL), BUDGET: num(r.BUDGET) })),
    bsMonth: to, bs: bs.map((r) => ({ ...r, AMOUNT: num(r.AMOUNT) })),
    ic: ic.map((r) => ({ ...r, MONTH: day(r.MONTH), SELLER_AMOUNT: num(r.SELLER_AMOUNT), BUYER_AMOUNT: num(r.BUYER_AMOUNT),
      MATCHED_AMOUNT: num(r.MATCHED_AMOUNT), DIFFERENCE: num(r.DIFFERENCE) })),
    source: 'live', latencyMs: Date.now() - t0,
  };
}

export async function entityDetail(persona: Persona, p: PeriodKey, entityId: string): Promise<EntityDetail> {
  const [from, to] = range(p);
  const [ents, rows, fte, months] = await Promise.all([
    entities(persona),
    query<CcRow>(persona, `SELECT COST_CENTER_ID, ANY_VALUE(COST_CENTER_NAME) AS COST_CENTER_NAME, ANY_VALUE(VENDOR) AS VENDOR, REPORT_LINE,
        SUM(ACTUAL_SIGNED_USD) AS ACTUAL, SUM(BUDGET_SIGNED_USD) AS BUDGET, SUM(SIGN * ACTUAL_USD_CC) AS ACTUAL_CC
        FROM ${DB}.APP.PL_LINES WHERE ENTITY_ID = ? AND MONTH BETWEEN ? AND ?
        GROUP BY COST_CENTER_ID, REPORT_LINE ORDER BY COST_CENTER_ID, REPORT_LINE`, [entityId, from, to]),
    query<{ COST_CENTER_ID: string; A: number; B: number }>(persona, `SELECT COST_CENTER_ID, ROUND(AVG(FTE_ACTUAL)) AS A, ROUND(AVG(FTE_BUDGET)) AS B
        FROM ${DB}.APP.HEADCOUNT_V WHERE ENTITY_ID = ? AND MONTH BETWEEN ? AND ? GROUP BY COST_CENTER_ID`, [entityId, from, to]),
    query<TrendPoint>(persona, `SELECT MONTH, SUM(ACTUAL_SIGNED_USD) AS ACTUAL, SUM(BUDGET_SIGNED_USD) AS BUDGET
        FROM ${DB}.APP.PL_LINES WHERE ENTITY_ID = ? GROUP BY MONTH ORDER BY MONTH`, [entityId]),
  ]);
  const entity = ents.find((e) => e.ENTITY_ID === entityId);
  if (!entity) throw new Error(`Entity ${entityId} isn’t visible to this role (row access policy).`);
  const f = Object.fromEntries(fte.map((x) => [x.COST_CENTER_ID, x]));
  return {
    period: p, persona, entity, source: 'live',
    rows: rows.map((r) => ({ ...r, ACTUAL: num(r.ACTUAL), BUDGET: num(r.BUDGET), ACTUAL_CC: num(r.ACTUAL_CC),
      FTE_ACTUAL: f[r.COST_CENTER_ID] ? num(f[r.COST_CENTER_ID].A) : null, FTE_BUDGET: f[r.COST_CENTER_ID] ? num(f[r.COST_CENTER_ID].B) : null })),
    months: months.map((r) => ({ MONTH: day(r.MONTH), ACTUAL: num(r.ACTUAL), BUDGET: num(r.BUDGET) })),
  };
}

export async function variance(persona: Persona, p: PeriodKey): Promise<Variance> {
  const [from, to] = range(p);
  const [rows, nii] = await Promise.all([
    query<VarRow>(persona, `SELECT ENTITY_ID, ANY_VALUE(ENTITY_NAME) AS ENTITY_NAME, COST_CENTER_ID, ANY_VALUE(COST_CENTER_NAME) AS COST_CENTER_NAME,
        ANY_VALUE(VENDOR) AS VENDOR, ACCOUNT, ANY_VALUE(ACCOUNT_NAME) AS ACCOUNT_NAME, ANY_VALUE(REPORT_LINE) AS REPORT_LINE,
        SUM(ACTUAL_USD) AS ACTUAL, SUM(BUDGET_USD) AS BUDGET, SUM(VARIANCE_USD) AS VAR, SUM(VARIANCE_CC_USD) AS VAR_CC, SUM(FX_EFFECT_USD) AS FX
        FROM ${DB}.APP.PL_LINES WHERE MONTH BETWEEN ? AND ?
        GROUP BY ENTITY_ID, COST_CENTER_ID, ACCOUNT ORDER BY VAR, ENTITY_ID, COST_CENTER_ID, ACCOUNT`, [from, to]),
    query<NiiRow>(persona, `SELECT ENTITY_ID, ANY_VALUE(ENTITY_NAME) AS ENTITY_NAME, PRODUCT, SUM(VOLUME_EFFECT_USD) AS VOLUME, SUM(RATE_EFFECT_USD) AS RATE,
        ROUND(AVG(AVG_BALANCE_M), 1) AS AVG_BALANCE_M, ROUND(AVG(BUDGET_BALANCE_M), 1) AS BUDGET_BALANCE_M,
        ROUND(AVG(RATE), 5) AS AVG_RATE, ROUND(AVG(BUDGET_RATE), 5) AS BUDGET_RATE
        FROM ${DB}.APP.NII_RATE_VOLUME WHERE MONTH BETWEEN ? AND ? GROUP BY ENTITY_ID, PRODUCT ORDER BY ENTITY_ID, PRODUCT`, [from, to]),
  ]);
  return {
    period: p, persona, source: 'live',
    rows: rows.map((r) => ({ ...r, ACTUAL: num(r.ACTUAL), BUDGET: num(r.BUDGET), VAR: num(r.VAR), VAR_CC: num(r.VAR_CC), FX: num(r.FX) }))
      .filter((r) => r.ACTUAL !== 0 || r.BUDGET !== 0),
    nii: nii.map((r) => ({ ...r, VOLUME: num(r.VOLUME), RATE: num(r.RATE), AVG_BALANCE_M: num(r.AVG_BALANCE_M), BUDGET_BALANCE_M: num(r.BUDGET_BALANCE_M),
      AVG_RATE: num(r.AVG_RATE), BUDGET_RATE: num(r.BUDGET_RATE) })),
  };
}

export async function outlook(persona: Persona): Promise<Outlook> {
  const [rows, run] = await Promise.all([
    query<OutlookRow>(persona, `SELECT ENTITY_ID, ANY_VALUE(ENTITY_NAME) AS ENTITY_NAME, REPORT_LINE, SUM(SIGN * YTD_USD) AS YTD, SUM(SIGN * FCST_USD) AS FCST,
        SUM(SIGN * OUTLOOK_USD) AS OUTLOOK, SUM(SIGN * FY_BUDGET_USD) AS BUDGET, SUM(SIGN * Q2_REFORECAST_OPEN_USD) AS Q2_OPEN
        FROM ${DB}.APP.OUTLOOK GROUP BY ENTITY_ID, REPORT_LINE ORDER BY ENTITY_ID, REPORT_LINE`),
    query<{ RUN_AT: unknown; LINES: number }>(persona, `SELECT RUN_AT, LINES FROM ${DB}.APP.FORECAST_RUNS`),
  ]);
  const r0 = run[0];
  return {
    persona, source: 'live',
    rows: rows.map((r) => ({ ...r, YTD: num(r.YTD), FCST: num(r.FCST), OUTLOOK: num(r.OUTLOOK), BUDGET: num(r.BUDGET), Q2_OPEN: num(r.Q2_OPEN) }))
      .sort((a, b) => ENTITY_ORDER.indexOf(a.ENTITY_ID) - ENTITY_ORDER.indexOf(b.ENTITY_ID)),
    run: { RUN_AT: r0?.RUN_AT instanceof Date ? r0.RUN_AT.toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : String(r0?.RUN_AT ?? ''), LINES: num(r0?.LINES) },
  };
}

/** Reruns the Snowpark driver-based forecast (group CFO only: the persona has no grant on the procedure). */
export async function runForecast(persona: Persona): Promise<ForecastRun> {
  if (persona !== 'cfo') throw new Error('Only the group CFO role can rerun the forecast. Switch “Viewing as” to Group CFO.');
  const t0 = Date.now();
  const rows = await query<{ RUN_DRIVER_FORECAST: string }>(persona, `CALL ${DB}.FIN.RUN_DRIVER_FORECAST()`);
  return { result: String(Object.values(rows[0] ?? {})[0] ?? ''), ms: Date.now() - t0, source: 'live' };
}

function unwrap(s: string): string {
  const t = s.trim();
  if (t.startsWith('"')) { try { return JSON.parse(t); } catch { /* plain text */ } }
  return t;
}

export async function commentary(persona: Persona, p: PeriodKey): Promise<Commentary> {
  const [c, v] = await Promise.all([consolidated(persona, p), variance(persona, p)]);
  const facts = buildFacts(p, c, v);
  const t0 = Date.now();
  const rows = await query<{ R: string }>(persona, `SELECT AI_COMPLETE(?, ?, {'temperature': 0, 'max_tokens': 1200}) AS R`, [COMPLETE_MODEL, commentaryPrompt(p, facts)]);
  const raw = rows[0]?.R;
  const draft = unwrap(typeof raw === 'string' ? raw : (raw as { choices?: { messages?: string }[] })?.choices?.[0]?.messages ?? JSON.stringify(raw));
  return { period: p, persona, facts, draft, check: checkFigures(draft, facts), model: `AI_COMPLETE (${COMPLETE_MODEL})`, latencyMs: Date.now() - t0, source: 'live' };
}

export async function ask(persona: Persona, question: string): Promise<Answer> {
  const payload = JSON.stringify({ messages: [{ role: 'user', content: [{ type: 'text', text: question }] }] });
  const t0 = Date.now();
  const rows = await query<{ C: string }>(persona,
    `SELECT TRY_PARSE_JSON(SNOWFLAKE.CORTEX.DATA_AGENT_RUN('${DB}.APP.FINANCE_AGENT', ?, TRUE)):content::STRING AS C`, [payload]);
  type ResultSet = { data: string[][]; resultSetMetaData: { rowType: { name: string }[] } };
  type Block = { type: string; text?: string; table?: { result_set?: ResultSet };
    tool_result?: { content?: { json?: { sql?: string; result_set?: ResultSet } }[] } };
  const blocks: Block[] = JSON.parse(rows[0]?.C ?? '[]');
  // The answer is the text and tables after the agent's last tool call; earlier text is planning.
  const lastTool = blocks.reduce((m, b, i) => (b.type === 'tool_use' || b.type === 'tool_result' ? i : m), -1);
  const parts: string[] = [];
  for (const b of blocks.slice(lastTool + 1)) {
    if (b.type === 'text' && b.text) parts.push(b.text.trim());
  }
  const results = blocks.flatMap((b) => b.tool_result?.content ?? []).map((c) => c.json).filter((j) => j?.sql);
  const last = results.pop();
  const text = parts.filter(Boolean).join('\n\n');
  if (!text) throw new Error('The Cortex Agent returned no text. Check that sql/setup.sql ran.');
  const rs = last?.result_set;
  return {
    question, text, sql: last?.sql, latencyMs: Date.now() - t0, model: 'Cortex Agent (orchestration: auto)', source: 'live',
    columns: rs?.resultSetMetaData.rowType.map((c) => c.name), rows: rs?.data.slice(0, 25),
  };
}
