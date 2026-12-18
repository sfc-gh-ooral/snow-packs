// Live mode: every screen reads INSTITUTIONAL_REPORTING_DEMO in Snowflake. Firm screens run as
// ICR_FIRM_ROLE. Client screens, the delivery preview and client questions run as that client's
// ICR_CLIENT_Cxx role, so the row access policy on the CLIENT views decides what comes back. Server only.
import { query } from './snowflake';
import type {
  AskAnswer, Cell, ClientId, ClientReport, Delivery, Fact, Firm, IcrData, Letter, Mandate, Provenance,
} from './icr-data';
import { CLIENT_ROLE, CLIENT_SHARE } from './icr-data';
import { buildFacts, letterPrompt } from './letter';

type R = Record<string, unknown>;
const MODEL = process.env.SNOWFLAKE_COMPLETE_MODEL ?? 'claude-sonnet-4-5';
const AGENT = 'INSTITUTIONAL_REPORTING_DEMO.OPS.CLIENT_AGENT';
const DB = 'INSTITUTIONAL_REPORTING_DEMO';

async function timed<T>(fn: () => Promise<T>): Promise<[T, number]> {
  const t0 = Date.now();
  const r = await fn();
  return [r, Date.now() - t0];
}
const live = (ms: number): Provenance => ({ source: 'live', ms });
const n = (v: unknown) => (v == null ? 0 : Number(v));
const s = (v: unknown) => (v == null ? '' : String(v));
// DATE columns arrive as Date objects at UTC midnight; format them in UTC.
const d = (v: unknown) => (v == null ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

export const SHARED_VIEWS = ['MANDATES', 'PERFORMANCE', 'MONTHLY_PERFORMANCE', 'DAILY_VALUES', 'HOLDINGS',
  'SECTOR_ATTRIBUTION', 'POSITION_CONTRIBUTION', 'TRANSACTIONS', 'CASH_FLOWS', 'FEES'] as const;

async function clientReport(id: ClientId, role: string): Promise<Omit<ClientReport, 'provenance'>> {
  const q = (sql: string) => query<R>(sql, [], role);
  const [mand, vis, perf, monthly, daily, sect, contrib, hold, txn, flows, fees] = await Promise.all([
    q(`SELECT * FROM ${DB}.CLIENT.MANDATES ORDER BY mandate_id`),
    q(`SELECT COUNT(DISTINCT client_id) AS N FROM ${DB}.CLIENT.MANDATES`),
    q(`SELECT mandate_id, period, port_return, bench_return FROM ${DB}.CLIENT.PERFORMANCE ORDER BY mandate_id, sort_key`),
    q(`SELECT mandate_id, TO_VARCHAR(month) AS M, port_return, bench_return, market_value_usd FROM ${DB}.CLIENT.MONTHLY_PERFORMANCE ORDER BY mandate_id, month`),
    q(`SELECT mandate_id, TO_VARCHAR(cal_date) AS D, port_return, bench_return FROM ${DB}.CLIENT.DAILY_VALUES ORDER BY mandate_id, cal_date`),
    q(`SELECT * FROM ${DB}.CLIENT.SECTOR_ATTRIBUTION ORDER BY mandate_id, total_effect DESC, sector`),
    q(`SELECT * FROM ${DB}.CLIENT.POSITION_CONTRIBUTION ORDER BY mandate_id, active_contribution DESC, security_name`),
    q(`SELECT * FROM ${DB}.CLIENT.HOLDINGS ORDER BY mandate_id, market_value_usd DESC, security_name`),
    q(`SELECT * FROM ${DB}.CLIENT.TRANSACTIONS ORDER BY mandate_id, trade_date DESC, transaction_id`),
    q(`SELECT mandate_id, TO_VARCHAR(flow_date) AS D, amount_usd, flow_type FROM ${DB}.CLIENT.CASH_FLOWS ORDER BY mandate_id, flow_date`),
    q(`SELECT * FROM ${DB}.CLIENT.FEES ORDER BY mandate_id, quarter_label`),
  ]);
  const by = (rows: R[], m: string) => rows.filter((r) => r.MANDATE_ID === m);
  const mandates: Mandate[] = mand.map((m) => {
    const id = String(m.MANDATE_ID);
    let p = 100, b = 100;
    const growth = by(daily, id).map((r) => { p *= 1 + n(r.PORT_RETURN); b *= 1 + n(r.BENCH_RETURN); return { date: s(r.D), port: +p.toFixed(3), bench: +b.toFixed(3) }; });
    return {
      mandateId: id, mandateName: s(m.MANDATE_NAME), strategy: s(m.STRATEGY), benchmark: s(m.BENCHMARK_NAME),
      inception: d(m.INCEPTION_DATE), mvUsd: n(m.MARKET_VALUE_USD),
      periods: by(perf, id).map((r) => ({ period: r.PERIOD as '1M' | 'QTD' | 'YTD', port: n(r.PORT_RETURN), bench: n(r.BENCH_RETURN) })),
      monthly: by(monthly, id).map((r) => ({ month: s(r.M).slice(0, 7), port: n(r.PORT_RETURN), bench: n(r.BENCH_RETURN), mvUsd: n(r.MARKET_VALUE_USD) })),
      growth: [{ date: '2025-12-31', port: 100, bench: 100 }, ...growth],
      sectors: by(sect, id).map((r) => ({ sector: s(r.SECTOR), portWeight: n(r.AVG_PORT_WEIGHT), benchWeight: n(r.AVG_BENCH_WEIGHT), allocation: n(r.ALLOCATION_EFFECT), selection: n(r.SELECTION_EFFECT) })),
      contributions: by(contrib, id).map((r) => ({ securityName: s(r.SECURITY_NAME), sector: s(r.SECTOR), portWeight: n(r.AVG_PORT_WEIGHT), benchWeight: n(r.AVG_BENCH_WEIGHT), ret: n(r.SECURITY_RETURN_QTD), active: n(r.ACTIVE_CONTRIBUTION) })),
      holdings: by(hold, id).map((r) => ({ securityName: s(r.SECURITY_NAME), assetClass: s(r.ASSET_CLASS), sector: s(r.SECTOR), quantity: n(r.QUANTITY), price: n(r.CLOSE_PRICE), mvUsd: n(r.MARKET_VALUE_USD), portWeight: n(r.PORT_WEIGHT), benchWeight: n(r.BENCH_WEIGHT) })),
      transactions: by(txn, id).map((r) => ({ id: s(r.TRANSACTION_ID), date: d(r.TRADE_DATE), securityName: s(r.SECURITY_NAME), side: s(r.SIDE), quantity: n(r.QUANTITY), price: n(r.PRICE), amountUsd: n(r.AMOUNT_USD), reason: s(r.REASON) })),
      flows: by(flows, id).map((r) => ({ date: s(r.D), amountUsd: n(r.AMOUNT_USD), type: s(r.FLOW_TYPE) })),
      invoices: by(fees, id).map((r) => ({ invoiceId: s(r.INVOICE_ID), quarter: s(r.QUARTER_LABEL), invoiceDate: d(r.INVOICE_DATE), aumUsd: n(r.AUM_BASIS_USD), schedule: s(r.FEE_SCHEDULE_ID), billedUsd: n(r.BILLED_FEE_USD) })),
    };
  });
  return {
    clientId: id, clientName: s(mand[0]?.CLIENT_NAME), role, clientsVisible: n(vis[0]?.N),
    asOf: d(mand[0]?.AS_OF_DATE), mandates,
  };
}

function toLetter(r: R): Letter {
  const facts = (typeof r.FACTS === 'string' ? JSON.parse(r.FACTS) : r.FACTS) as Fact[];
  return {
    draftId: s(r.DRAFT_ID), clientId: s(r.CLIENT_ID) as ClientId, quarter: s(r.QUARTER_LABEL), createdAt: s(r.CREATED).slice(0, 16),
    model: s(r.MODEL), text: s(r.LETTER_TEXT), facts, status: r.STATUS === 'Approved' ? 'Approved' : 'Draft',
    approvedAt: r.APPROVED == null ? null : s(r.APPROVED).slice(0, 16),
  };
}
const LETTER_SQL = `SELECT draft_id, client_id, quarter_label, TO_VARCHAR(created_at, 'YYYY-MM-DD HH24:MI') AS CREATED, model, letter_text,
  facts, status, TO_VARCHAR(approved_at, 'YYYY-MM-DD HH24:MI') AS APPROVED, latency_ms FROM OPS.LETTER_DRAFTS`;

// The agent's final answer: every text and table block after the last tool call.
function parseAgent(clientId: ClientId, question: string, resp: R, ms: number): AskAnswer {
  const content = (resp.content as R[] | undefined) ?? [];
  let last = -1;
  content.forEach((c, i) => { if (c.type === 'tool_use' || c.type === 'tool_result') last = i; });
  const text = content.slice(last + 1).filter((c) => c.type === 'text').map((c) => String(c.text)).join('\n').trim();
  let sql: string | undefined;
  for (const c of content) {
    const tr = c.tool_result as R | undefined;
    for (const part of (tr?.content as R[] | undefined) ?? []) {
      const q = (part.json as R | undefined)?.sql;
      if (q) sql = String(q);
    }
  }
  const tbl = content.filter((c) => c.type === 'table').map((c) => c.table as R).pop();
  let table: AskAnswer['table'];
  if (tbl) {
    const rs = tbl.result_set as R;
    const rowType = ((rs.resultSetMetaData as R).rowType as R[]).map((t) => ({ name: String(t.name), type: String(t.type) }));
    const isNum = (t: string) => /fixed|real|number|float/i.test(t);
    const rows = ((rs.data as unknown[][]) ?? []).slice(0, 50).map((r) =>
      r.map((v, i): Cell => (v == null || v === '' ? null : isNum(rowType[i].type) ? Number(v) : String(v))));
    table = { columns: rowType.map((t) => t.name), rows };
  }
  return { clientId, question, text: text || 'The agent returned no text.', sql, table, provenance: live(ms) };
}

export const liveData: IcrData = {
  async firm() {
    const [res, ms] = await timed(async () => {
      const [cfg, clients, mand, lim, fees, rep, aum] = await Promise.all([
        query<R>('SELECT firm_name, TO_VARCHAR(as_of_date) AS AS_OF, TO_VARCHAR(perf_end) AS PERF_END, quarter_label FROM OPS.CONFIG'),
        query<R>('SELECT client_id, client_name, client_type FROM CORE.CLIENTS ORDER BY client_id'),
        query<R>('SELECT * FROM REPORTING.MANDATE_SUMMARY ORDER BY mandate_id'),
        query<R>('SELECT * FROM REPORTING.LIMIT_CHECKS ORDER BY is_breach DESC, actual_pct / max_weight_pct DESC, mandate_id, subject'),
        query<R>('SELECT * FROM REPORTING.FEE_CHECK ORDER BY is_exception DESC, quarter_label DESC, mandate_id'),
        query<R>(`SELECT r.*, c.client_name, TO_VARCHAR(r.stage_entered, 'YYYY-MM-DD HH24:MI') AS ENTERED,
            DATEDIFF(day, r.stage_entered, (SELECT as_of_date FROM OPS.CONFIG)) AS DAYS
          FROM OPS.REPORT_STATUS r JOIN CORE.CLIENTS c USING (client_id) ORDER BY r.client_id`),
        query<R>(`SELECT TO_VARCHAR(month) AS M, SUM(market_value_usd) AS AUM FROM REPORTING.MONTHLY_RETURNS GROUP BY 1 ORDER BY 1`),
      ]);
      const c = cfg[0];
      return {
        firm: s(c.FIRM_NAME), asOf: s(c.AS_OF), perfEnd: s(c.PERF_END), quarter: s(c.QUARTER_LABEL),
        clients: clients.map((r) => ({ clientId: s(r.CLIENT_ID) as ClientId, clientName: s(r.CLIENT_NAME), clientType: s(r.CLIENT_TYPE) })),
        mandates: mand.map((r) => ({
          mandateId: s(r.MANDATE_ID), clientId: s(r.CLIENT_ID) as ClientId, clientName: s(r.CLIENT_NAME), clientType: s(r.CLIENT_TYPE),
          mandateName: s(r.MANDATE_NAME), strategy: s(r.STRATEGY), benchmark: s(r.BENCHMARK_NAME), mvUsd: n(r.MARKET_VALUE_USD),
          qtdPort: n(r.QTD_PORT), qtdBench: n(r.QTD_BENCH), ytdPort: n(r.YTD_PORT), ytdBench: n(r.YTD_BENCH),
          breaches: n(r.BREACHES), feeExceptions: n(r.FEE_EXCEPTIONS),
        })),
        limits: lim.map((r) => ({ mandateId: s(r.MANDATE_ID), limitType: s(r.LIMIT_TYPE), subject: s(r.SUBJECT), maxPct: n(r.MAX_WEIGHT_PCT), actualPct: n(r.ACTUAL_PCT), isBreach: !!r.IS_BREACH })),
        fees: fees.map((r) => ({
          invoiceId: s(r.INVOICE_ID), mandateId: s(r.MANDATE_ID), clientId: s(r.CLIENT_ID) as ClientId, quarter: s(r.QUARTER_LABEL),
          aumUsd: n(r.AUM_BASIS_USD), schedule: s(r.FEE_SCHEDULE_ID), breaksApplied: s(r.BREAKPOINTS_APPLIED_MUSD), breaksContract: s(r.BREAKPOINTS_CONTRACT_MUSD),
          billedUsd: n(r.BILLED_FEE_USD), expectedUsd: n(r.EXPECTED_FEE_USD), differenceUsd: n(r.DIFFERENCE_USD), isException: !!r.IS_EXCEPTION,
        })),
        reports: rep.map((r) => ({
          clientId: s(r.CLIENT_ID) as ClientId, clientName: s(r.CLIENT_NAME), quarter: s(r.QUARTER_LABEL), stage: s(r.STAGE),
          stageEntered: s(r.ENTERED), daysInStage: n(r.DAYS), slaDays: n(r.SLA_DAYS), ownerTeam: s(r.OWNER_TEAM), waitingOn: r.WAITING_ON == null ? null : s(r.WAITING_ON),
        })),
        aumByMonth: aum.map((r) => ({ month: s(r.M).slice(0, 7), aumUsd: n(r.AUM) })),
      };
    });
    return { ...res, provenance: live(ms) } satisfies Firm;
  },

  async client(id) {
    const [res, ms] = await timed(() => clientReport(id, CLIENT_ROLE(id)));
    return { ...res, provenance: live(ms) };
  },

  async letter(id) {
    const [rows, ms] = await timed(() => query<R>(LETTER_SQL + ' WHERE client_id = ? ORDER BY created_at DESC, draft_id DESC LIMIT 1', [id]));
    return rows.length ? { ...toLetter(rows[0]), provenance: live(ms) } : null;
  },

  async draftLetter(id) {
    const t0 = Date.now();
    // The fact pack: this client's own numbers (read as its role) plus the firm's limit and fee checks.
    const [firm, one] = await Promise.all([liveData.firm(), clientReport(id, CLIENT_ROLE(id))]);
    const facts = buildFacts(firm, one);
    const prompt = letterPrompt(firm.firm, one.clientName, firm.quarter, facts);
    const out = await query<{ T: string }>('SELECT AI_COMPLETE(?, ?) AS T', [MODEL, prompt]);
    let text = String(out[0].T ?? '');
    if (text.startsWith('"')) { try { text = JSON.parse(text); } catch { /* keep raw */ } }
    const ms = Date.now() - t0;
    const draftId = `L-${id}-${Date.now().toString(36).toUpperCase()}`;
    await query(`INSERT INTO OPS.LETTER_DRAFTS (draft_id, client_id, quarter_label, created_at, model, letter_text, facts, status, latency_ms)
      SELECT ?, ?, ?, OPS.BIZ_NOW(), ?, ?, PARSE_JSON(?), 'Draft', ?`, [draftId, id, firm.quarter, MODEL, text.trim(), JSON.stringify(facts), ms]);
    await query(`INSERT INTO OPS.REPORT_EVENTS SELECT ?, ?, OPS.BIZ_NOW(), stage, 'Letter drafted with AI_COMPLETE (' || ? || ')' FROM OPS.REPORT_STATUS WHERE client_id = ?`, [id, firm.quarter, MODEL, id]);
    const rows = await query<R>(LETTER_SQL + ' WHERE draft_id = ?', [draftId]);
    return { ...toLetter(rows[0]), provenance: live(ms) };
  },

  async approveLetter(id, draftId) {
    const t0 = Date.now();
    const upd = await query<R>(`UPDATE OPS.LETTER_DRAFTS SET status = 'Approved', approved_at = OPS.BIZ_NOW() WHERE draft_id = ? AND client_id = ? AND status = 'Draft'`, [draftId, id]);
    if (!n(upd[0]?.['number of rows updated'])) throw new Error('Draft not found, or already approved');
    await query(`UPDATE OPS.REPORT_STATUS SET stage = 'Approved', stage_entered = OPS.BIZ_NOW(), waiting_on = 'Scheduled delivery' WHERE client_id = ? AND stage <> 'Delivered'`, [id]);
    await query(`INSERT INTO OPS.REPORT_EVENTS SELECT ?, quarter_label, OPS.BIZ_NOW(), 'Approved', 'Quarterly letter approved' FROM OPS.REPORT_STATUS WHERE client_id = ?`, [id, id]);
    const rows = await query<R>(LETTER_SQL + ' WHERE draft_id = ?', [draftId]);
    return { ...toLetter(rows[0]), provenance: live(Date.now() - t0) };
  },

  async delivery(id) {
    const [res, ms] = await timed(async () => {
      const share = CLIENT_SHARE(id), role = CLIENT_ROLE(id);
      const [shares, grants, name] = await Promise.all([
        query<R>("SHOW SHARES LIKE 'ICR_%'"),
        query<R>('SHOW GRANTS TO SHARE IDENTIFIER(?)', [share]),
        query<R>('SELECT client_name FROM CORE.CLIENTS WHERE client_id = ?', [id]),
      ]);
      const count = (r: string, v: string) => query<R>(`SELECT COUNT(*) AS N, COUNT(DISTINCT client_id) AS C FROM ${DB}.CLIENT.${v}`, [], r);
      const objects = await Promise.all(SHARED_VIEWS.map(async (v) => {
        const [f, c] = await Promise.all([count('ICR_FIRM_ROLE', v), count(role, v)]);
        return { view: v, firmRows: n(f[0].N), clientRows: n(c[0].N), firmClients: n(f[0].C), clientClients: n(c[0].C) };
      }));
      const prev = async (v: string, sql: string) => {
        const rows = await query<R>(sql, [], role);
        const columns = rows.length ? Object.keys(rows[0]) : [];
        return { view: v, columns, rows: rows.map((r) => columns.map((c): Cell => (r[c] == null ? null : typeof r[c] === 'number' ? (r[c] as number) : String(r[c])))) };
      };
      const preview = await Promise.all([
        prev('MANDATES', `SELECT client_name, mandate_id, mandate_name, benchmark_name, ROUND(market_value_usd, 0) AS market_value_usd FROM ${DB}.CLIENT.MANDATES ORDER BY mandate_id`),
        prev('PERFORMANCE', `SELECT mandate_id, period, ROUND(port_return, 4) AS port_return, ROUND(bench_return, 4) AS bench_return FROM ${DB}.CLIENT.PERFORMANCE ORDER BY mandate_id, sort_key`),
        prev('FEES', `SELECT mandate_id, quarter_label, ROUND(aum_basis_usd, 0) AS aum_basis_usd, billed_fee_usd FROM ${DB}.CLIENT.FEES ORDER BY mandate_id, quarter_label`),
      ]);
      const sh = shares.find((r) => String(r.kind) === 'OUTBOUND' && String(r.name).endsWith(share));
      return {
        clientId: id, clientName: s(name[0]?.CLIENT_NAME), share, role,
        createdOn: sh ? new Date(String(sh.created_on)).toISOString().slice(0, 10) : null, consumerAccounts: sh ? s(sh.to).trim() : '',
        grants: grants.map((g) => ({ privilege: s(g.privilege), grantedOn: s(g.granted_on), name: s(g.name).split('.').slice(-2).join('.') })),
        objects, preview,
      };
    });
    return { ...res, provenance: live(ms) } satisfies Delivery;
  },

  async ask(id, question) {
    const body = JSON.stringify({ messages: [{ role: 'user', content: [{ type: 'text', text: question }] }] });
    const [rows, ms] = await timed(() => query<{ R: string }>('SELECT SNOWFLAKE.CORTEX.DATA_AGENT_RUN(?, ?, TRUE)::VARCHAR AS R', [AGENT, body], CLIENT_ROLE(id)));
    return parseAgent(id, question, JSON.parse(rows[0].R), ms);
  },
};
