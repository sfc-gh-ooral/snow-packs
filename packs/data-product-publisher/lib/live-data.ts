// Live mode: every screen reads DATA_PRODUCT_DEMO in Snowflake. Provider screens run as
// DPP_DEMO_ROLE; the masking preview and the consumer preview run as the three
// DPP_*_CONSUMER roles, each holding exactly one tier's database role. Server only.
import { query } from './snowflake';
import type {
  AskAnswer, Catalog, Cell, ColumnInfo, ConsumerDetail, ConsumerSummary, DppData,
  MaskPreview, PreviewTable, Provenance, SemanticInfo, Signal, Tier, TierRows, Usage, WeeklyPoint,
} from './dpp-data';
import { TIERS } from './dpp-data';

type R = Record<string, unknown>;
const MODEL = process.env.SNOWFLAKE_COMPLETE_MODEL ?? 'claude-sonnet-4-5';
const AGENT = 'DATA_PRODUCT_DEMO.OPS.PRODUCT_AGENT';
const CONSUMER_ROLE: Record<Tier, string> = { Basic: 'DPP_BASIC_CONSUMER', Standard: 'DPP_STANDARD_CONSUMER', Premium: 'DPP_PREMIUM_CONSUMER' };

async function timed<T>(fn: () => Promise<T>): Promise<[T, number]> {
  const t0 = Date.now();
  const r = await fn();
  return [r, Date.now() - t0];
}
const live = (ms: number): Provenance => ({ source: 'live', ms });
const num = (v: unknown) => (v == null ? 0 : Number(v));
const str = (v: unknown) => (v == null ? null : String(v));

// Fixed preview queries per table (identifiers can't be bound, so only these four run).
const PREVIEW_SQL: Record<PreviewTable, string> = {
  FUNDAMENTALS_QUARTERLY: `SELECT issuer_id, fiscal_quarter, revenue_musd, net_income_musd, ebitda_musd, eps, net_debt_musd, adj_ebitda_musd
    FROM DATA_PRODUCT_DEMO.PRODUCT.FUNDAMENTALS_QUARTERLY WHERE fiscal_quarter = '2026-Q3' ORDER BY issuer_id LIMIT 6`,
  ESG_SCORES: `SELECT issuer_id, TO_VARCHAR(as_of_month) AS as_of_month, esg_score, env_score, social_score, gov_score, carbon_intensity, controversy_flag
    FROM DATA_PRODUCT_DEMO.PRODUCT.ESG_SCORES WHERE as_of_month = '2026-11-01' ORDER BY issuer_id LIMIT 6`,
  DAILY_PRICES: `SELECT issuer_id, TO_VARCHAR(trade_date) AS trade_date, close_px, volume, vwap
    FROM DATA_PRODUCT_DEMO.PRODUCT.DAILY_PRICES WHERE trade_date = '2026-11-27' ORDER BY issuer_id LIMIT 6`,
  CREDIT_EVENTS: `SELECT event_id, issuer_id, TO_VARCHAR(event_date) AS event_date, event_type, severity
    FROM DATA_PRODUCT_DEMO.PRODUCT.CREDIT_EVENTS ORDER BY event_date DESC, event_id LIMIT 6`,
};
const COUNT_SQL: Record<PreviewTable, string> = {
  FUNDAMENTALS_QUARTERLY: 'SELECT COUNT(*) AS N FROM DATA_PRODUCT_DEMO.PRODUCT.FUNDAMENTALS_QUARTERLY',
  ESG_SCORES: 'SELECT COUNT(*) AS N FROM DATA_PRODUCT_DEMO.PRODUCT.ESG_SCORES',
  DAILY_PRICES: 'SELECT COUNT(*) AS N FROM DATA_PRODUCT_DEMO.PRODUCT.DAILY_PRICES',
  CREDIT_EVENTS: 'SELECT COUNT(*) AS N FROM DATA_PRODUCT_DEMO.PRODUCT.CREDIT_EVENTS',
};

function rowsOf(rows: R[]): { columns: string[]; rows: Cell[][] } {
  const columns = rows.length ? Object.keys(rows[0]) : [];
  return { columns, rows: rows.map((r) => columns.map((c) => (r[c] == null ? null : typeof r[c] === 'boolean' ? (r[c] as boolean) : typeof r[c] === 'number' ? (r[c] as number) : String(r[c])))) };
}

function summary(r: R): ConsumerSummary {
  return {
    consumerId: String(r.CONSUMER_ID), consumerName: String(r.CONSUMER_NAME), tier: r.TIER as Tier,
    region: String(r.REGION), segment: String(r.SEGMENT), customerSince: String(r.CUSTOMER_SINCE), renewalDate: String(r.RENEWAL_DATE),
    annualFeeUsd: num(r.ANNUAL_FEE_USD), daysToRenewal: num(r.DAYS_TO_RENEWAL), reads30d: num(r.READS_30D),
    priorAvg30d: num(r.PRIOR_AVG_30D), changePct: r.CHANGE_PCT == null ? null : Number(r.CHANGE_PCT),
    maskedReads30d: num(r.MASKED_READS_30D), maskedColumns: str(r.MASKED_COLUMNS),
  };
}
const SUMMARY_SQL = `SELECT consumer_id, consumer_name, tier, region, segment, TO_VARCHAR(customer_since) AS customer_since,
  TO_VARCHAR(renewal_date) AS renewal_date, annual_fee_usd, days_to_renewal, reads_30d, prior_avg_30d, change_pct,
  masked_reads_30d, masked_columns FROM OPS.CONSUMER_SUMMARY`;

function pivotWeekly(rows: R[]): WeeklyPoint[] {
  const by = new Map<string, WeeklyPoint>();
  rows.sort((a, b) => String(a.TABLE_NAME).localeCompare(String(b.TABLE_NAME)));
  for (const r of rows) {
    const w = String(r.WEEK);
    const p = by.get(w) ?? { week: w };
    p[String(r.TABLE_NAME)] = num(r.READS);
    by.set(w, p);
  }
  return [...by.values()].sort((a, b) => a.week.localeCompare(b.week));
}

// The agent's final answer: every text and table block after the last tool call.
function parseAgent(tier: Tier, question: string, resp: R, ms: number): AskAnswer {
  const content = (resp.content as R[] | undefined) ?? [];
  let last = -1;
  content.forEach((c, i) => { if (c.type === 'tool_use' || c.type === 'tool_result') last = i; });
  const tail = content.slice(last + 1);
  const text = tail.filter((c) => c.type === 'text').map((c) => String(c.text)).join('\n').trim();
  let sql: string | undefined;
  for (const c of content) {
    const tr = c.tool_result as R | undefined;
    for (const part of (tr?.content as R[] | undefined) ?? []) {
      const s = (part.json as R | undefined)?.sql;
      if (s) sql = String(s);
    }
  }
  const tbl = content.filter((c) => c.type === 'table').map((c) => c.table as R).pop();
  let table: AskAnswer['table'];
  let emptyColumns: string[] = [];
  if (tbl) {
    const rs = tbl.result_set as R;
    const rowType = ((rs.resultSetMetaData as R).rowType as R[]).map((t) => ({ name: String(t.name), type: String(t.type) }));
    const isNum = (t: string) => /fixed|real|number|float/i.test(t);
    const rows = ((rs.data as unknown[][]) ?? []).slice(0, 200).map((r) =>
      r.map((v, i) => (v == null || v === '' ? null : isNum(rowType[i].type) ? Number(v) : String(v))));
    table = { columns: rowType.map((t) => t.name), rows };
    emptyColumns = rows.length ? table.columns.filter((_, i) => rows.every((r) => r[i] == null)) : [];
  }
  return { tier, question, text, sql, table, emptyColumns, provenance: live(ms) };
}

export const liveData: DppData = {
  async catalog() {
    const [res, ms] = await timed(async () => {
      const [cfg, tiers, tables, cols, fresh, ents, shares] = await Promise.all([
        query<R>('SELECT TO_VARCHAR(as_of_date) AS AS_OF, provider_name, product_name FROM OPS.CONFIG'),
        query<R>(`SELECT t.*, (SELECT COUNT(*) FROM OPS.CONSUMERS c WHERE c.tier = t.tier) AS CONSUMERS FROM OPS.TIERS t ORDER BY tier_rank`),
        query<R>('SELECT * FROM OPS.PRODUCT_TABLES ORDER BY position'),
        query<R>('SELECT * FROM OPS.PRODUCT_COLUMNS ORDER BY position'),
        query<R>('SELECT table_name, TO_VARCHAR(latest_date) AS LATEST_DATE, row_count FROM OPS.CATALOG_FRESHNESS'),
        query<R>('SELECT e.* FROM OPS.ENTITLEMENTS e JOIN OPS.PRODUCT_TABLES t USING (table_name) ORDER BY e.consumer_id, t.position'),
        query<R>("SHOW SHARES LIKE 'DPP_%'"),
      ]);
      const rank: Record<string, number> = { Basic: 1, Standard: 2, Premium: 3 };
      const shareInfo = await Promise.all(shares.filter((s) => String(s.kind) === 'OUTBOUND').map(async (s) => {
        const name = String(s.name).split('.').pop()!;
        const grants = await query<R>(`SHOW GRANTS TO SHARE IDENTIFIER(?)`, [name]);
        const tier = (TIERS.find((t) => name.includes(t.toUpperCase())) ?? 'Basic') as Tier;
        const to = String(s.to ?? '').trim();
        return {
          name, tier, createdOn: new Date(String(s.created_on)).toISOString().slice(0, 10), consumerAccounts: to ? to.split(',').length : 0,
          grants: grants.map((g) => `${g.privilege} on ${String(g.granted_on).toLowerCase().replace('_', ' ')} ${g.name}`),
        };
      }));
      const tierInfo = tiers.map((t) => {
        const r = Number(t.TIER_RANK);
        return {
          tier: t.TIER as Tier, rank: r, databaseRole: String(t.DATABASE_ROLE), shareName: String(t.SHARE_NAME),
          listPriceUsd: num(t.LIST_PRICE_USD), description: String(t.DESCRIPTION), consumers: num(t.CONSUMERS),
          tables: tables.filter((x) => rank[String(x.MIN_TIER)] <= r).length,
          columns: cols.filter((c) => rank[String(c.MIN_TIER)] <= r).length,
        };
      });
      return {
        asOf: String(cfg[0].AS_OF), provider: String(cfg[0].PROVIDER_NAME), product: String(cfg[0].PRODUCT_NAME),
        tiers: tierInfo,
        tables: tables.map((t) => {
          const f = fresh.find((x) => x.TABLE_NAME === t.TABLE_NAME);
          return {
            table: String(t.TABLE_NAME), displayName: String(t.DISPLAY_NAME), minTier: t.MIN_TIER as Tier, cadence: String(t.REFRESH_CADENCE),
            grain: String(t.GRAIN), description: String(t.DESCRIPTION), latestDate: str(f?.LATEST_DATE), rowCount: num(f?.ROW_COUNT),
            columns: cols.filter((c) => c.TABLE_NAME === t.TABLE_NAME).map((c): ColumnInfo => ({
              column: String(c.COLUMN_NAME), dataType: String(c.DATA_TYPE), minTier: c.MIN_TIER as Tier, description: String(c.DESCRIPTION),
            })),
          };
        }),
        shares: shareInfo.sort((a, b) => rank[a.tier] - rank[b.tier]),
        entitlements: ents.map((e) => ({ consumerId: String(e.CONSUMER_ID), consumerName: String(e.CONSUMER_NAME), tier: e.TIER as Tier, table: String(e.TABLE_NAME), access: e.ACCESS as 'Full' | 'Partial' | 'None' })),
      };
    });
    return { ...res, provenance: live(ms) } satisfies Catalog;
  },

  async maskPreview(table) {
    const [tiers, ms] = await timed(() => Promise.all(TIERS.map(async (tier): Promise<TierRows> => {
      const role = CONSUMER_ROLE[tier];
      try {
        const [rows, count] = await Promise.all([query<R>(PREVIEW_SQL[table], [], role), query<R>(COUNT_SQL[table], [], role)]);
        return { tier, role, ...rowsOf(rows), rowCount: num(count[0]?.N) };
      } catch (e) {
        const msg = String(e instanceof Error ? e.message : e);
        // Expected for tables above the tier: the view isn't granted to that tier's database role.
        if (/does not exist or not authorized/i.test(msg)) return { tier, role, columns: [], rows: [], rowCount: null, error: 'Not in this tier: the view is not granted to its database role' };
        throw e;
      }
    })));
    return { table, tiers, provenance: live(ms) } satisfies MaskPreview;
  },

  async semanticView() {
    const [rows, ms] = await timed(() => query<R>('DESCRIBE SEMANTIC VIEW DATA_PRODUCT_DEMO.PRODUCT.ISSUER_INTELLIGENCE_SV'));
    const names = (kind: string) => [...new Set(rows.filter((r) => r.object_kind === kind).map((r) => String(r.object_name).toLowerCase()))];
    const comment = rows.find((r) => r.object_kind == null && r.property === 'COMMENT');
    return {
      name: 'ISSUER_INTELLIGENCE_SV', comment: String(comment?.property_value ?? ''),
      tables: names('TABLE'), dimensions: names('DIMENSION'), facts: names('FACT'), metrics: names('METRIC'),
      provenance: live(ms),
    } satisfies SemanticInfo;
  },

  async listing(tier) {
    const [rows, ms] = await timed(() => query<R>(`SELECT tier, title, subtitle, description, sample_questions::VARCHAR AS Q, model,
      TO_VARCHAR(created_at, 'YYYY-MM-DD HH24:MI') AS CREATED_AT FROM OPS.LISTING_DRAFTS WHERE tier = ? ORDER BY draft_id DESC LIMIT 1`, [tier]));
    if (!rows.length) return null;
    const r = rows[0];
    return { tier, title: String(r.TITLE), subtitle: String(r.SUBTITLE), description: String(r.DESCRIPTION), sampleQuestions: JSON.parse(String(r.Q)),
      model: String(r.MODEL), createdAt: String(r.CREATED_AT), provenance: live(ms) };
  },

  async draftListing(tier) {
    const [out, ms] = await timed(async () => {
      const rows = await query<R>(`
        WITH cols AS (
          SELECT LISTAGG(pc.table_name || '.' || pc.column_name || ' (' || pc.description || ')', '; ') AS c
          FROM OPS.PRODUCT_COLUMNS pc JOIN OPS.TIERS x ON x.tier = pc.min_tier
          WHERE x.tier_rank <= (SELECT tier_rank FROM OPS.TIERS WHERE tier = ?)
        )
        SELECT AI_COMPLETE(
          model => ?,
          prompt => 'You write Snowflake private-listing copy for a fictional data provider, Northwind Data. Product: Northwind Issuer Intelligence, '
            || ? || ' tier: ' || (SELECT description FROM OPS.TIERS WHERE tier = ?) || '. Columns included: ' || (SELECT c FROM cols)
            || '. Write a title (max 60 characters), a subtitle (max 110 characters), a description of two short paragraphs in plain language for analysts at asset managers and banks, '
            || 'and exactly 4 sample questions a subscriber could ask in plain English that can be answered ONLY with the included columns. '
            || 'Do not name any real company, index or data vendor. Do not mention prices or contract terms. Say the data is synthetic.',
          response_format => {'type': 'json', 'schema': {'type': 'object', 'properties': {
            'title': {'type': 'string'}, 'subtitle': {'type': 'string'}, 'description': {'type': 'string'},
            'sample_questions': {'type': 'array', 'items': {'type': 'string'}}}, 'required': ['title', 'subtitle', 'description', 'sample_questions']}}
        )::VARCHAR AS J`, [tier, MODEL, tier, tier]);
      const j = JSON.parse(String(rows[0].J));
      const qs: string[] = (j.sample_questions ?? []).slice(0, 4).map(String);
      await query(`INSERT INTO OPS.LISTING_DRAFTS (tier, title, subtitle, description, sample_questions, model)
        SELECT ?, ?, ?, ?, PARSE_JSON(?), ?`, [tier, String(j.title), String(j.subtitle), String(j.description), JSON.stringify(qs), MODEL]);
      return { title: String(j.title), subtitle: String(j.subtitle), description: String(j.description), sampleQuestions: qs };
    });
    return { tier, ...out, model: MODEL, createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '), provenance: live(ms) };
  },

  async ask(tier, question) {
    const body = JSON.stringify({ messages: [{ role: 'user', content: [{ type: 'text', text: question }] }] });
    const [rows, ms] = await timed(() => query<{ R: string }>('SELECT SNOWFLAKE.CORTEX.DATA_AGENT_RUN(?, ?, TRUE)::VARCHAR AS R', [AGENT, body], CONSUMER_ROLE[tier]));
    return parseAgent(tier, question, JSON.parse(rows[0].R), ms);
  },

  async usage() {
    const [res, ms] = await timed(async () => {
      const [cfg, cons, sig, cols, reg, weekly] = await Promise.all([
        query<R>('SELECT TO_VARCHAR(as_of_date) AS AS_OF FROM OPS.CONFIG'),
        query<R>(SUMMARY_SQL + ' ORDER BY consumer_id'),
        query<R>('SELECT * FROM OPS.USAGE_SIGNALS ORDER BY sort_key, subject'),
        query<R>('SELECT table_name, column_name, min_tier, reads_90d, masked_reads_90d, consumers_90d, TO_VARCHAR(last_read) AS LAST_READ FROM OPS.TABLE_USAGE ORDER BY position'),
        query<R>('SELECT * FROM OPS.REGION_TABLE_USAGE ORDER BY region, reads_90d DESC, table_name'),
        query<R>(`SELECT TO_VARCHAR(DATE_TRUNC('week', usage_date)) AS WEEK, table_name, SUM(queries) AS READS
          FROM OPS.CONSUMER_USAGE WHERE usage_date >= '2026-06-01' GROUP BY 1, 2`),
      ]);
      return {
        asOf: String(cfg[0].AS_OF), consumers: cons.map(summary),
        signals: sig.map((s): Signal => ({ signal: s.SIGNAL as Signal['signal'], subjectId: String(s.SUBJECT_ID), subject: String(s.SUBJECT), evidence: String(s.EVIDENCE), valueUsd: s.VALUE_USD == null ? null : Number(s.VALUE_USD) })),
        columns: cols.map((c) => ({ table: String(c.TABLE_NAME), column: String(c.COLUMN_NAME), minTier: c.MIN_TIER as Tier, reads90d: num(c.READS_90D), maskedReads90d: num(c.MASKED_READS_90D), consumers90d: num(c.CONSUMERS_90D), lastRead: str(c.LAST_READ) })),
        regions: reg.map((r) => ({ region: String(r.REGION), table: String(r.TABLE_NAME), reads90d: num(r.READS_90D), sharePct: Number(r.SHARE_PCT) })),
        weekly: pivotWeekly(weekly),
      };
    });
    return { ...res, provenance: live(ms) } satisfies Usage;
  },

  async consumer(id) {
    const [res, ms] = await timed(async () => {
      const [cons, weekly, top] = await Promise.all([
        query<R>(SUMMARY_SQL + ' WHERE consumer_id = ?', [id]),
        query<R>(`SELECT TO_VARCHAR(DATE_TRUNC('week', usage_date)) AS WEEK, table_name, SUM(queries) AS READS
          FROM OPS.CONSUMER_USAGE WHERE consumer_id = ? AND usage_date >= '2026-06-01' GROUP BY 1, 2`, [id]),
        query<R>(`SELECT table_name, column_name, min_tier, SUM(queries) AS READS, BOOLOR_AGG(masked_read) AS MASKED
          FROM OPS.USAGE_ENRICHED WHERE consumer_id = ? AND usage_date > DATEADD(day, -30, (SELECT as_of_date FROM OPS.CONFIG))
          GROUP BY 1, 2, 3 ORDER BY READS DESC, 1, 2 LIMIT 8`, [id]),
      ]);
      if (!cons.length) return null;
      return {
        consumer: summary(cons[0]), weekly: pivotWeekly(weekly),
        topColumns: top.map((t) => ({ table: String(t.TABLE_NAME), column: String(t.COLUMN_NAME), minTier: t.MIN_TIER as Tier, reads30d: num(t.READS), masked: !!t.MASKED })),
      };
    });
    return res ? { ...res, provenance: live(ms) } satisfies ConsumerDetail : null;
  },
};
