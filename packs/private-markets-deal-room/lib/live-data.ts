// Live mode: every screen reads the objects that sql/setup.sql builds. Server only.
// All values go through bind variables; nothing user-supplied is concatenated into SQL.
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { query, ROLE } from './snowflake';
import { FIELD_LABELS, type AskAnswer, type Box, type CompanyDetail, type Deal, type DealData, type DealDetail, type DocDetail, type DocList, type DocMeta, type ExtractedField, type Extraction, type MonitorRow, type Overview } from './types';

type Row = Record<string, unknown>;
const AGENT = process.env.SNOWFLAKE_AGENT_NAME ?? 'PRIVATE_MARKETS_DEMO.DEALS.DEAL_ROOM_AGENT';
const SEARCH = 'PRIVATE_MARKETS_DEMO.DEALS.DOC_SEARCH';

const num = (x: unknown) => (x === null || x === undefined || x === '' ? 0 : Number(x));
const numOrNull = (x: unknown) => (x === null || x === undefined || x === '' ? null : Number(x));
const str = (x: unknown) => (x === null || x === undefined ? '' : String(x));
const day = (x: unknown) => (x instanceof Date ? x.toISOString().slice(0, 10) : str(x).slice(0, 10));
const parse = <T,>(x: unknown): T => (typeof x === 'string' ? JSON.parse(x) : x) as T;

async function timed<T>(fn: () => Promise<T>): Promise<[T, number]> {
  const t0 = Date.now();
  const r = await fn();
  return [r, Date.now() - t0];
}

type RawBox = { page: number; upper_left: [number, number]; lower_right: [number, number] };
type ExtractResult = { response?: Row; citations?: { bounding_boxes?: Record<string, RawBox[]> }; error?: string | null };
function toFields(docType: string, raw: unknown): ExtractedField[] {
  const r = parse<ExtractResult>(raw ?? '{}') ?? {};
  const bb = r.citations?.bounding_boxes ?? {};
  return (FIELD_LABELS[docType] ?? []).map(([key, label]) => ({
    key, label, value: str(r.response?.[key]),
    boxes: (bb[key] ?? []).map((b): Box => ({ page: b.page, upperLeft: b.upper_left, lowerRight: b.lower_right })),
  }));
}

const toDeal = (d: Row): Deal => ({
  dealId: str(d.DEAL_ID), project: str(d.PROJECT_NAME), target: str(d.TARGET_NAME), sector: str(d.SECTOR), stage: str(d.STAGE), fundId: str(d.FUND_ID),
  ev: num(d.EV_MUSD), entryMultiple: num(d.ENTRY_MULTIPLE), enteredDate: day(d.ENTERED_DATE), statusDate: day(d.STATUS_DATE),
  equityCheck: num(d.EQUITY_CHECK_MUSD), sectorPctIfClosed: num(d.SECTOR_PCT_IF_CLOSED), sectorLimit: num(d.SECTOR_LIMIT_PCT), memoFile: d.MEMO_FILE ? str(d.MEMO_FILE) : null,
});

const toMonitor = (r: Row): MonitorRow => ({
  companyId: str(r.COMPANY_ID), company: str(r.COMPANY_NAME), fundId: str(r.FUND_ID), fundName: str(r.FUND_NAME), sector: str(r.SECTOR),
  cost: num(r.COST_MUSD), fairValue: num(r.FAIR_VALUE_MUSD), testQuarter: str(r.TEST_QUARTER),
  netLeverage: num(r.NET_LEVERAGE), maxLeverage: num(r.MAX_NET_LEVERAGE), coverage: num(r.INTEREST_COVERAGE), minCoverage: num(r.MIN_INTEREST_COVERAGE),
  leverageHeadroom: num(r.LEVERAGE_HEADROOM_PCT), coverageHeadroom: num(r.COVERAGE_HEADROOM_PCT), covenantStatus: str(r.COVENANT_STATUS) as MonitorRow['covenantStatus'],
  lastVsPlan: numOrNull(r.LAST_Q_EBITDA_VS_PLAN_PCT), priorVsPlan: numOrNull(r.PRIOR_Q_EBITDA_VS_PLAN_PCT), planStatus: str(r.PLAN_STATUS) as MonitorRow['planStatus'],
  severity: num(r.SEVERITY_RANK), reportFile: str(r.REPORT_FILE), termSheetFile: str(r.TERM_SHEET_FILE), commentary: str(r.COMMENTARY),
});

const toMeta = (d: Row): DocMeta => ({
  file: str(d.FILE_NAME), docType: str(d.DOC_TYPE), title: str(d.TITLE), companyId: str(d.COMPANY_ID), company: str(d.COMPANY_NAME), dealId: str(d.DEAL_ID),
  fundId: str(d.FUND_ID), quarter: str(d.FISCAL_QUARTER), date: day(d.DOC_DATE),
});

async function extractOnStage(stage: string, file: string, docType: string): Promise<[Row, number]> {
  const [rows, ms] = await timed(() => query<Row>(
    `SELECT AI_EXTRACT(file => TO_FILE(?, ?), responseFormat => t.template, citation => TRUE) AS R
     FROM DEALS.EXTRACT_TEMPLATES t WHERE t.doc_type = ?`, [stage, file, docType]));
  if (!rows.length) throw new Error(`No extraction template for ${docType}`);
  return [rows[0], ms];
}

// Full text with AI_PARSE_DOCUMENT (OCR mode, as in setup) and the same chunking setup uses for Cortex Search.
async function parseOnStage(stage: string, file: string): Promise<{ text: string; chunks: string[] }> {
  const [r] = await query<Row>(
    `SELECT p.content AS T, SNOWFLAKE.CORTEX.SPLIT_TEXT_RECURSIVE_CHARACTER(p.content, 'none', 1400, 150) AS C
     FROM (SELECT AI_PARSE_DOCUMENT(TO_FILE(?, ?), {'mode': 'OCR'}):content::STRING AS content) p`, [stage, file]);
  return { text: str(r?.T), chunks: parse<string[]>(r?.C) ?? [] };
}

// Re-parse a DEAL_DOCS file in place: replace its DOC_TEXT row and DOC_CHUNKS rows. DOC_SEARCH picks the
// new chunks up on its next refresh (TARGET_LAG 1 day).
async function reparseDealDoc(file: string): Promise<{ parsedChars: number; chunks: number }> {
  const { text } = await parseOnStage('@DEALS.DEAL_DOCS', file);
  await query('DELETE FROM DEALS.DOC_TEXT WHERE file_name = ?', [file]);
  await query('INSERT INTO DEALS.DOC_TEXT (file_name, content) SELECT ?, ?', [file, text]);
  await query('DELETE FROM DEALS.DOC_CHUNKS WHERE file_name = ?', [file]);
  await query(`INSERT INTO DEALS.DOC_CHUNKS
    SELECT t.file_name, m.title, m.doc_type, m.fund_id, m.deal_id, m.company_id, COALESCE(pc.company_name, dl.target_name), m.fiscal_quarter, m.doc_date,
           c.index, c.value::STRING
    FROM DEALS.DOC_TEXT t JOIN DEALS.DOCUMENTS m ON m.file_name = t.file_name
    LEFT JOIN DEALS.PORTFOLIO_COMPANIES pc ON pc.company_id = m.company_id LEFT JOIN DEALS.DEALS dl ON dl.deal_id = m.deal_id,
    LATERAL FLATTEN(input => SNOWFLAKE.CORTEX.SPLIT_TEXT_RECURSIVE_CHARACTER(t.content, 'none', 1400, 150)) c
    WHERE t.file_name = ?`, [file]);
  const [c] = await query<Row>('SELECT COUNT(*) AS N FROM DEALS.DOC_CHUNKS WHERE file_name = ?', [file]);
  return { parsedChars: text.length, chunks: num(c?.N) };
}

export const liveData: DealData = {
  async overview(): Promise<Overview> {
    const [[funds, nav, pipe, exp, alerts], latencyMs] = await timed(() => Promise.all([
      query<Row>('SELECT * FROM DEALS.FUND_METRICS ORDER BY fund_id'),
      query<Row>(`SELECT TO_CHAR(quarter_end, 'YYYY-MM-DD') AS Q, fund_id, nav_musd FROM DEALS.FUND_NAV_QUARTERLY
                  WHERE quarter_end >= '2020-12-31' ORDER BY quarter_end, fund_id`),
      query<Row>(`SELECT * FROM DEALS.PIPELINE ORDER BY ARRAY_POSITION(stage::VARIANT, ARRAY_CONSTRUCT('Signed','IC review','Diligence','Screening','Sourced')), ev_musd DESC`),
      query<Row>('SELECT * FROM DEALS.SECTOR_EXPOSURE ORDER BY fund_id, pct_of_commitments DESC'),
      query<Row>(`SELECT COUNT_IF(covenant_status = 'BREACH') AS B, COUNT_IF(plan_status = 'MISSED TWICE') AS M, COUNT_IF(covenant_status = 'WATCH' OR plan_status = 'MISSED ONCE') AS W FROM DEALS.COMPANY_MONITOR`),
    ]));
    const byQ = new Map<string, Overview['nav'][number]>();
    for (const r of nav) {
      const q = str(r.Q); const e = byQ.get(q) ?? { quarter: q, F2: null, F3: null, F4: null };
      e[str(r.FUND_ID) as 'F2' | 'F3' | 'F4'] = num(r.NAV_MUSD); byQ.set(q, e);
    }
    return {
      funds: funds.map((f) => ({
        fundId: str(f.FUND_ID), fundName: str(f.FUND_NAME), vintage: num(f.VINTAGE), strategy: str(f.STRATEGY), status: str(f.STATUS), lpCount: num(f.LP_COUNT),
        commitment: num(f.COMMITMENT_MUSD), called: num(f.CALLED_MUSD), unfunded: num(f.UNFUNDED_MUSD), distributed: num(f.DISTRIBUTED_MUSD), nav: num(f.NAV_MUSD),
        dpi: num(f.DPI), tvpi: num(f.TVPI), netIrr: numOrNull(f.NET_IRR_PCT),
      })),
      nav: [...byQ.values()],
      pipeline: pipe.map(toDeal),
      exposure: exp.map((e) => ({ fundId: str(e.FUND_ID), fundName: str(e.FUND_NAME), sector: str(e.SECTOR), holdings: num(e.HOLDINGS), cost: num(e.COST_MUSD), pct: num(e.PCT_OF_COMMITMENTS), limit: num(e.SECTOR_LIMIT_PCT), overLimit: e.OVER_LIMIT === true })),
      alerts: { breaches: num(alerts[0]?.B), missedTwice: num(alerts[0]?.M), watch: num(alerts[0]?.W) },
      source: 'snowflake', role: ROLE, latencyMs,
    };
  },

  async deal(id): Promise<DealDetail | null> {
    const [res, latencyMs] = await timed(async () => {
      const [d] = await query<Row>('SELECT * FROM DEALS.PIPELINE WHERE deal_id = ?', [id]);
      if (!d) return null;
      const deal = toDeal(d);
      const ext = deal.memoFile ? await query<Row>('SELECT result FROM DEALS.DOC_EXTRACT WHERE file_name = ?', [deal.memoFile]) : [];
      const fields = toFields('Deal memo', ext[0]?.RESULT);
      const f = Object.fromEntries(fields.map((x) => [x.key, x.value]));
      // Prior deals with a similar thesis and risks: Cortex Search over every deal memo.
      const q = `${deal.sector}. ${f.thesis ?? ''} ${f.key_risks ?? ''}`.slice(0, 1500);
      const rows = await query<{ R: string }>('SELECT SNOWFLAKE.CORTEX.SEARCH_PREVIEW(?, ?) AS R',
        [SEARCH, JSON.stringify({ query: q, columns: ['file_name', 'deal_id', 'chunk'], filter: { '@eq': { doc_type: 'Deal memo' } }, limit: 6 })]);
      const hits = (parse<{ results: Row[] }>(rows[0].R).results ?? []).filter((h) => str(h.deal_id) !== id);
      const ids = [...new Set(hits.map((h) => str(h.deal_id)))].slice(0, 3);
      const info = ids.length ? await query<Row>(`SELECT deal_id, project_name, target_name, outcome FROM DEALS.DEALS WHERE ARRAY_CONTAINS(deal_id::VARIANT, PARSE_JSON(?))`, [JSON.stringify(ids)]) : [];
      const similar = ids.map((did) => {
        const h = hits.find((x) => str(x.deal_id) === did)!; const i = info.find((x) => str(x.DEAL_ID) === did) ?? {};
        const scores = (h['@scores'] ?? {}) as Row;
        const text = str(h.chunk); const at = text.indexOf('KEY RISKS');
        return { file: str(h.file_name), dealId: did, project: str(i.PROJECT_NAME), target: str(i.TARGET_NAME), score: Math.round(num(scores.cosine_similarity) * 100) / 100, outcome: str(i.OUTCOME),
          snippet: (at >= 0 ? text.slice(at + 10, at + 330) : text.slice(0, 320)).replace(/\s+/g, ' ').trim() };
      });
      return { deal, fields, similar };
    });
    return res && { ...res, source: 'snowflake', role: ROLE, latencyMs };
  },

  async documents(): Promise<DocList> {
    const [docs, latencyMs] = await timed(() => query<Row>(
      `SELECT m.*, COALESCE(pc.company_name, d.target_name) AS company_name FROM DEALS.DOCUMENTS m
       JOIN DIRECTORY(@DEALS.DEAL_DOCS) dir ON dir.relative_path = m.file_name
       LEFT JOIN DEALS.PORTFOLIO_COMPANIES pc ON pc.company_id = m.company_id LEFT JOIN DEALS.DEALS d ON d.deal_id = m.deal_id
       ORDER BY m.doc_date DESC, m.file_name`));
    return { docs: docs.map(toMeta), source: 'snowflake', role: ROLE, latencyMs };
  },

  async document(file): Promise<DocDetail | null> {
    const [res, latencyMs] = await timed(async () => {
      const [m] = await query<Row>(`SELECT m.*, COALESCE(pc.company_name, d.target_name) AS company_name FROM DEALS.DOCUMENTS m
        LEFT JOIN DEALS.PORTFOLIO_COMPANIES pc ON pc.company_id = m.company_id LEFT JOIN DEALS.DEALS d ON d.deal_id = m.deal_id WHERE m.file_name = ?`, [file]);
      if (!m) return null;
      const [[e], [t], [c]] = await Promise.all([
        query<Row>('SELECT result, extracted_at FROM DEALS.DOC_EXTRACT WHERE file_name = ?', [file]),
        query<Row>('SELECT LENGTH(content) AS N FROM DEALS.DOC_TEXT WHERE file_name = ?', [file]),
        query<Row>('SELECT COUNT(*) AS N FROM DEALS.DOC_CHUNKS WHERE file_name = ?', [file]),
      ]);
      const meta = toMeta(m);
      return { meta, fields: toFields(meta.docType, e?.RESULT), parsedChars: num(t?.N), chunks: num(c?.N), extractedAt: e?.EXTRACTED_AT instanceof Date ? e.EXTRACTED_AT.toISOString() : str(e?.EXTRACTED_AT) };
    });
    return res && { ...res, source: 'snowflake', role: ROLE, latencyMs };
  },

  async reextract(file): Promise<Extraction> {
    const [m] = await query<Row>('SELECT doc_type FROM DEALS.DOCUMENTS WHERE file_name = ?', [file]);
    if (!m) throw new Error('Unknown document');
    // AI_EXTRACT re-reads the fields while AI_PARSE_DOCUMENT re-parses the text and search chunks.
    const t0 = Date.now();
    const [[row], parsed] = await Promise.all([extractOnStage('@DEALS.DEAL_DOCS', file, str(m.DOC_TYPE)), reparseDealDoc(file)]);
    const r = parse<ExtractResult>(row.R);
    return { fields: toFields(str(m.DOC_TYPE), r), file, stage: '@DEAL_DOCS', error: r.error ?? null, ...parsed, source: 'snowflake', role: ROLE, latencyMs: Date.now() - t0 };
  },

  async upload(name, base64, docType): Promise<Extraction> {
    // Stage the PDF with PUT, refresh the directory table, then run AI_EXTRACT with the template for its type and AI_PARSE_DOCUMENT.
    const safe = `${randomUUID().slice(0, 8)}_${name.replace(/[^A-Za-z0-9._-]/g, '_').replace(/\.pdf$/i, '').slice(0, 60)}.pdf`;
    const dir = mkdtempSync(join(tmpdir(), 'pmdr-'));
    const path = join(dir, safe);
    try {
      writeFileSync(path, Buffer.from(base64, 'base64'));
      const t0 = Date.now();
      await query(`PUT 'file://${path.replace(/'/g, '')}' @APP.UPLOADS AUTO_COMPRESS = FALSE OVERWRITE = TRUE`);
      await query('ALTER STAGE APP.UPLOADS REFRESH');
      const [[row], parsed] = await Promise.all([extractOnStage('@APP.UPLOADS', safe, docType), parseOnStage('@APP.UPLOADS', safe)]);
      const latencyMs = Date.now() - t0;
      const r = parse<ExtractResult>(row.R);
      const counts = { parsedChars: parsed.text.length, chunks: parsed.chunks.length };
      await query('INSERT INTO APP.UPLOAD_EXTRACTS (file_name, doc_type, result, parsed_chars, chunks, latency_ms) SELECT ?, ?, PARSE_JSON(?), ?, ?, ?',
        [safe, docType, JSON.stringify(r), counts.parsedChars, counts.chunks, latencyMs]);
      return { fields: toFields(docType, r), file: safe, stage: '@APP.UPLOADS', error: r.error ?? null, ...counts, source: 'snowflake', role: ROLE, latencyMs };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },

  async monitor() {
    const [[rows, acc], latencyMs] = await timed(() => Promise.all([
      query<Row>('SELECT * FROM DEALS.COMPANY_MONITOR ORDER BY severity_rank, company_name'),
      query<Row>('SELECT * FROM DEALS.EXTRACTION_ACCURACY'),
    ]));
    return { rows: rows.map(toMonitor), accuracy: { reports: num(acc[0]?.REPORTS), exact: num(acc[0]?.REPORTS_ALL_FIELDS_EXACT) }, source: 'snowflake' as const, role: ROLE, latencyMs };
  },

  async company(id): Promise<CompanyDetail | null> {
    const [res, latencyMs] = await timed(async () => {
      const [[m], [pc], k] = await Promise.all([
        query<Row>('SELECT * FROM DEALS.COMPANY_MONITOR WHERE company_id = ?', [id]),
        query<Row>('SELECT * FROM DEALS.PORTFOLIO_COMPANIES WHERE company_id = ?', [id]),
        query<Row>('SELECT * FROM DEALS.KPI_QUARTERLY WHERE company_id = ? ORDER BY fiscal_quarter', [id]),
      ]);
      if (!m || !pc) return null;
      return {
        row: toMonitor(m), description: str(pc.DESCRIPTION), hq: str(pc.HEADQUARTERS), invested: day(pc.INVESTED_DATE),
        netDebt: num(m.NET_DEBT_MUSD), ltmEbitda: num(m.LTM_EBITDA_MUSD), ltmInterest: num(m.LTM_INTEREST_MUSD),
        kpis: k.map((x) => ({ quarter: str(x.FISCAL_QUARTER), planEbitda: num(x.PLAN_EBITDA_MUSD), actualEbitda: numOrNull(x.ACTUAL_EBITDA_MUSD), planRevenue: num(x.PLAN_REVENUE_MUSD),
          actualRevenue: numOrNull(x.ACTUAL_REVENUE_MUSD), vsPlan: numOrNull(x.EBITDA_VS_PLAN_PCT), source: str(x.ACTUAL_SOURCE), file: x.SOURCE_FILE ? str(x.SOURCE_FILE) : null })),
      };
    });
    return res && { ...res, source: 'snowflake', role: ROLE, latencyMs };
  },

  async ask(question): Promise<AskAnswer> {
    const body = JSON.stringify({ messages: [{ role: 'user', content: [{ type: 'text', text: question }] }] });
    const [rows, latencyMs] = await timed(() => query<{ R: string }>('SELECT SNOWFLAKE.CORTEX.DATA_AGENT_RUN(?, ?, TRUE)::VARCHAR AS R', [AGENT, body]));
    const content: Row[] = JSON.parse(rows[0].R).content ?? [];
    // The answer is every text block after the last tool call (the agent often splits text around a table).
    const lastTool = content.reduce((i, c, n) => (c.type === 'tool_use' || c.type === 'tool_result' ? n : i), -1);
    const text = content.slice(lastTool + 1).filter((c) => c.type === 'text').map((c) => str(c.text)).join('\n').trim();
    let sql: string | undefined, columns: string[] | undefined, out: (string | number | null)[][] | undefined;
    const tools = new Set<string>(); const cites = new Map<string, string>();
    for (const c of content) {
      const tu = c.tool_use as Row | undefined, tr = c.tool_result as Row | undefined;
      if (tu?.name && tu.type !== 'system_agentic_semantic_context') tools.add(str(tu.name));
      for (const part of (tr?.content as Row[] | undefined) ?? []) {
        const j = part.json as Row | undefined;
        if (!j) continue;
        if (j.sql) sql = str(j.sql);
        const rs = j.result_set as { resultSetMetaData?: { rowType?: { name: string }[] }; data?: (string | null)[][] } | undefined;
        if (rs?.data) {
          columns = rs.resultSetMetaData?.rowType?.map((x) => x.name);
          out = rs.data.slice(0, 50).map((r) => r.map((v) => (v !== null && /^-?\d+\.\d{6,}$/.test(v) ? String(Math.round(Number(v) * 100) / 100) : v)));
          // Files named in the result set (source_file, report_file, term_sheet_file) are citations too.
          for (const r of rs.data) for (const v of r) if (typeof v === 'string' && /^(QR|TS|MEMO)_[A-Z0-9_-]+\.pdf$/.test(v)) cites.set(v, cites.get(v) ?? '');
        }
        for (const s of (j.search_results as Row[] | undefined) ?? []) if (s.doc_id) cites.set(str(s.doc_id), str(s.doc_title));
      }
    }
    // Citations are the files the answer names (in its text or its table), with titles from Cortex Search where known.
    const named = new Set([...text.matchAll(/(?:QR|TS|MEMO)_[A-Z0-9_-]+\.pdf/g)].map((m) => m[0]));
    for (const r of out ?? []) for (const v of r) if (typeof v === 'string' && cites.has(v)) named.add(v);
    const names: Record<string, string> = { fund_data: 'Cortex Analyst: DEAL_ROOM_SV', system_execute_sql: 'Cortex Analyst: DEAL_ROOM_SV', documents: 'Cortex Search: DOC_SEARCH' };
    return { text: text || '(No text in agent response.)', sql, columns, rows: out, tools: [...new Set([...tools].map((t) => names[t] ?? t))], citations: [...named].map((file) => ({ file, title: cites.get(file) ?? '' })), source: 'snowflake', role: ROLE, latencyMs };
  },
};
