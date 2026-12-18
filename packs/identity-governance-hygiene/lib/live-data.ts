// Live mode: every screen reads Snowflake views as IDENTITY_GOVERNANCE_HYGIENE_RUNTIME, decisions are
// inserted into AUDIT.REMEDIATION_DECISIONS, and the Identity Agent runs the Cortex Agent through
// SNOWFLAKE.CORTEX.DATA_AGENT_RUN. Latency shown in the UI is measured here, in live mode only. Server only.
import type { IdentityData } from './identity-data';
import { ROLE, query } from './snowflake';
import type { AccessAssignment, AgentAnswer, DecisionRecord, IdentityDetail, IdentitySummary, ModeStatus, RemediationItem, UseCaseSummary } from './types';

const DB = 'IDENTITY_GOVERNANCE_HYGIENE_DB';
const AGENT = process.env.SNOWFLAKE_AGENT_NAME ?? `${DB}.CORE.IDENTITY_GOVERNANCE_AGENT`;
const MAX_TABLE_ROWS = 200;
const ALREADY_DECIDED = 'This proposal has already been decided. Refresh the queue before retrying.';
type R = Record<string, unknown>;

const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v == null ? null : String(v).slice(0, 10));
const stamp = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? null : String(v));
const STATUS: Record<string, RemediationItem['status']> = { ACCEPT: 'ACCEPTED', EDIT: 'ACCEPTED', REJECT: 'REJECTED', ESCALATE: 'ESCALATED' };

/** Pure: turn a Snowflake error into the next step a reader can take, without echoing raw server text. */
export function liveErrorDetail(error: unknown): string {
  const message = String(error instanceof Error ? error.message : error).toLowerCase();
  const code = (error as { code?: unknown })?.code;
  if (message.includes('does not exist or not authorized') || code === '002003' || code === 2003) {
    return 'Snowflake could not find the pack\'s objects for the runtime role. Run sql/setup.sql as ACCOUNTADMIN (it grants IDENTITY_GOVERNANCE_HYGIENE_RUNTIME to the user who runs it), then restart npm run dev.';
  }
  if (message.includes('role') && (message.includes('not granted') || message.includes('not assigned'))) {
    return 'Your Snowflake user does not have IDENTITY_GOVERNANCE_HYGIENE_RUNTIME. Run sql/setup.sql as the user in SNOWFLAKE_USERNAME, or GRANT ROLE IDENTITY_GOVERNANCE_HYGIENE_RUNTIME TO USER <you>.';
  }
  if (message.includes('jwt') || message.includes('authenticat') || message.includes('private key') || message.includes('token')) {
    return 'Could not sign in to Snowflake. Check SNOWFLAKE_ACCOUNT, SNOWFLAKE_USERNAME, and that the public key is registered on that user (ALTER USER ... SET RSA_PUBLIC_KEY_2).';
  }
  if (message.includes('cortex') || message.includes('agent')) {
    return 'The Cortex Agent call failed. Check that Cortex Agents are available in this account\'s region and that setup created IDENTITY_GOVERNANCE_AGENT.';
  }
  return `Live Snowflake query failed${code ? ` (error ${String(code)})` : ''}. Check setup and runtime grants.`;
}

async function sql<T = R>(text: string, binds: (string | number | null)[] = []): Promise<T[]> {
  try {
    return await query<T>(text, binds);
  } catch (error) {
    throw new Error(liveErrorDetail(error));
  }
}

async function timed<T>(fn: () => Promise<T>): Promise<[T, number]> {
  const t0 = Date.now();
  const value = await fn();
  return [value, Date.now() - t0];
}

/** Pure: answer text, generated SQL, result table, and tool names from a DATA_AGENT_RUN response. */
export function parseAgentResponse(response: R): Pick<AgentAnswer, 'text' | 'sql' | 'table' | 'tools'> {
  const content = (response.content as R[] | undefined) ?? [];
  const text = content.filter((item) => item.type === 'text').map((item) => String(item.text)).join('\n').trim();
  const uses = content.filter((item) => item.type === 'tool_use').map((item) => (item.tool_use as R | undefined) ?? {});
  const tools = [...new Set(uses.map((use) => String(use.name ?? '')).filter((name) => name && !/^(system_|data_to_chart$|server_skill$)/.test(name)))];
  const sqlUse = [...uses].reverse().find((use) => (use.input as R | undefined)?.sql);
  const tables = content.filter((item) => item.type === 'table' && item.table).map((item) => item.table as R);
  let table: AgentAnswer['table'] = null;
  if (tables.length) {
    const resultSet = (tables.at(-1)!.result_set as R | undefined) ?? {};
    const rowType = (((resultSet.resultSetMetaData as R | undefined)?.rowType as R[] | undefined) ?? []);
    const numeric = rowType.map((column) => /fixed|real|number|float/i.test(String(column.type ?? '')));
    const rows = (((resultSet.data as unknown[][] | undefined) ?? []).slice(0, MAX_TABLE_ROWS)).map((raw) => raw.map((value, index) => (value == null ? null : numeric[index] ? Number(value) : String(value))));
    table = { columns: rowType.map((column) => String(column.name)), rows };
  }
  return { text: text || '(The agent returned no text.)', sql: sqlUse ? String((sqlUse.input as R).sql) : null, table, tools };
}

export const agentRequestBody = (question: string) => JSON.stringify({ messages: [{ role: 'user', content: [{ type: 'text', text: question }] }] });

const item = (row: R): RemediationItem => ({
  proposal_id: String(row.PROPOSAL_ID), use_case: String(row.USE_CASE), use_case_label: String(row.USE_CASE_LABEL),
  object_type: String(row.OBJECT_TYPE), object_id: String(row.OBJECT_ID), object_name: String(row.OBJECT_NAME),
  identity_id: row.IDENTITY_ID == null ? null : String(row.IDENTITY_ID), current_value: String(row.CURRENT_VALUE), proposed_value: String(row.PROPOSED_VALUE),
  evidence: String(row.EVIDENCE), confidence: Number(row.CONFIDENCE), owner_name: String(row.OWNER_NAME ?? ''),
  severity: row.SEVERITY as RemediationItem['severity'], opened_on: day(row.OPENED_ON)!, sla_due_on: day(row.SLA_DUE_ON)!,
  sla_state: row.SLA_STATE as RemediationItem['sla_state'], status: STATUS[String(row.EFFECTIVE_STATUS)] ?? 'OPEN',
  latest_decision: (row.LATEST_DECISION ?? null) as RemediationItem['latest_decision'], final_value: (row.FINAL_VALUE ?? null) as string | null,
  comment: (row.COMMENT ?? null) as string | null, decided_by: (row.DECIDED_BY ?? null) as string | null, decided_at: stamp(row.DECIDED_AT),
});

const summary = (row: R): IdentitySummary => ({ identity_id: String(row.IDENTITY_ID), display_name: String(row.DISPLAY_NAME), email: String(row.EMAIL), department: String(row.DEPARTMENT), title: String(row.TITLE), lifecycle_state: String(row.LIFECYCLE_STATE), finding_count: Number(row.FINDING_COUNT) });
const QUEUE_ORDER = "ORDER BY CASE severity WHEN 'CRITICAL' THEN 1 WHEN 'HIGH' THEN 2 WHEN 'MEDIUM' THEN 3 ELSE 4 END, sla_due_on, proposal_id";

async function status(): Promise<ModeStatus> {
  const [row] = await sql(`SELECT seed, as_of_date FROM ${DB}.CORE.PACK_METADATA LIMIT 1`);
  return { active_mode: 'live', live_available: true, live_configured: true, seed: Number(row.SEED), as_of_date: day(row.AS_OF_DATE)!, freshness: 'Live Snowflake views' };
}

async function queue(useCase?: string): Promise<RemediationItem[]> {
  const rows = await sql(`SELECT * FROM ${DB}.CORE.REMEDIATION_QUEUE WHERE (? IS NULL OR use_case = ?) ${QUEUE_ORDER}`, [useCase ?? null, useCase ?? null]);
  return rows.map(item);
}

export const liveData: IdentityData = {
  status,

  async overview() {
    const [mode, cases, [counts]] = await Promise.all([
      status(),
      sql(`SELECT use_case, use_case_label, findings, open_count, accepted_count, rejected_count, escalated_count, finding_rate FROM ${DB}.CORE.USE_CASE_SUMMARY ORDER BY use_case`),
      sql(`SELECT (SELECT COUNT(*) FROM ${DB}.CORE.IDENTITIES) AS identities, (SELECT COUNT(*) FROM ${DB}.CORE.ASSIGNMENTS) AS access_assignments, COUNT_IF(severity = 'CRITICAL') AS critical_findings, COUNT_IF(effective_status = 'OPEN') AS open_findings FROM ${DB}.CORE.REMEDIATION_QUEUE`),
    ]);
    const useCases: UseCaseSummary[] = cases.map((row) => ({ use_case: String(row.USE_CASE), label: String(row.USE_CASE_LABEL), findings: Number(row.FINDINGS), open_count: Number(row.OPEN_COUNT), accepted_count: Number(row.ACCEPTED_COUNT), rejected_count: Number(row.REJECTED_COUNT), escalated_count: Number(row.ESCALATED_COUNT), finding_rate: Number(row.FINDING_RATE) }));
    return { mode, identities: Number(counts.IDENTITIES), access_assignments: Number(counts.ACCESS_ASSIGNMENTS), critical_findings: Number(counts.CRITICAL_FINDINGS), open_findings: Number(counts.OPEN_FINDINGS), use_cases: useCases };
  },

  async identities(search) {
    const term = search?.trim() || null;
    const rows = await sql(`SELECT identity_id, display_name, email, department, title, lifecycle_state, finding_count FROM ${DB}.CORE.IDENTITY_SUMMARY
      WHERE (? IS NULL OR CONTAINS(LOWER(display_name), LOWER(?)) OR CONTAINS(LOWER(email), LOWER(?))) ORDER BY finding_count DESC, display_name`, [term, term, term]);
    return rows.map(summary);
  },

  async identity(id) {
    const [person] = await sql(`SELECT * FROM ${DB}.CORE.IDENTITY_SUMMARY WHERE identity_id = ?`, [id]);
    if (!person) throw new Error('Identity not found.');
    const [access, auth, findings] = await Promise.all([
      sql(`SELECT assignment_id, application_name, entitlement_name, permission_code, access_level, source, assigned_on, last_used_on, risk_level FROM ${DB}.CORE.IDENTITY_ACCESS WHERE identity_id = ? ORDER BY application_name, entitlement_name`, [id]),
      sql(`SELECT method, enrolled_on, last_used_on, phishing_resistant FROM ${DB}.CORE.AUTHENTICATION_METHODS WHERE identity_id = ? ORDER BY method`, [id]),
      sql(`SELECT * FROM ${DB}.CORE.REMEDIATION_QUEUE WHERE identity_id = ? ${QUEUE_ORDER}`, [id]),
    ]);
    const detail: IdentityDetail = {
      ...summary(person),
      manager_name: String(person.MANAGER_NAME), joined_on: day(person.JOINED_ON)!, left_on: day(person.LEFT_ON),
      access: access.map((row): AccessAssignment => ({ assignment_id: String(row.ASSIGNMENT_ID), application_name: String(row.APPLICATION_NAME), entitlement_name: String(row.ENTITLEMENT_NAME), permission_code: String(row.PERMISSION_CODE), access_level: String(row.ACCESS_LEVEL), source: String(row.SOURCE), assigned_on: day(row.ASSIGNED_ON)!, last_used_on: day(row.LAST_USED_ON)!, risk_level: String(row.RISK_LEVEL) })),
      authentication_methods: auth.map((row) => ({ method: String(row.METHOD), enrolled_on: day(row.ENROLLED_ON)!, last_used_on: day(row.LAST_USED_ON)!, phishing_resistant: Boolean(row.PHISHING_RESISTANT) })),
      findings: findings.map(item),
    };
    return detail;
  },

  queue,

  async decisions() {
    const rows = await sql(`SELECT decision_id, proposal_id, decision, final_value, comment, decided_by, decided_at FROM ${DB}.AUDIT.REMEDIATION_DECISIONS ORDER BY decided_at DESC`);
    return rows.map((row): DecisionRecord => ({ decision_id: String(row.DECISION_ID), proposal_id: String(row.PROPOSAL_ID), decision: row.DECISION as DecisionRecord['decision'], final_value: (row.FINAL_VALUE ?? null) as string | null, comment: (row.COMMENT ?? null) as string | null, decided_by: String(row.DECIDED_BY), decided_at: stamp(row.DECIDED_AT)! }));
  },

  async decide(request) {
    const current = (await queue()).find((row) => row.proposal_id === request.proposal_id);
    if (!current) throw new Error('Proposal not found.');
    if (current.status !== request.expected_status) throw new Error(ALREADY_DECIDED);
    if (request.decision === 'EDIT' && (!request.final_value || request.final_value === current.current_value)) throw new Error('An edit must provide a changed final value.');
    const decisionId = `LIVE-${crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
    const finalValue = request.final_value || (request.decision === 'ACCEPT' ? current.proposed_value : null);
    // Insert only if the finding has no decision yet, so a stale screen can't overwrite another reviewer's decision.
    const [merged] = await sql<Record<string, unknown>>(`MERGE INTO ${DB}.AUDIT.REMEDIATION_DECISIONS t
      USING (SELECT ? AS proposal_id) s ON t.proposal_id = s.proposal_id
      WHEN NOT MATCHED THEN INSERT (decision_id, proposal_id, decision, final_value, comment, decided_by, decided_at, request_id)
        VALUES (?, s.proposal_id, ?, ?, ?, CURRENT_USER(), CURRENT_TIMESTAMP(), ?)`,
      [request.proposal_id, decisionId, request.decision, finalValue, request.comment ?? null, request.request_id]);
    if (!Number(Object.values(merged ?? {})[0] ?? 0)) throw new Error(ALREADY_DECIDED);
    // Two MERGEs can still race; the first recorded decision counts (REMEDIATION_QUEUE), so a later one is reported as a conflict.
    const [first] = await sql<{ DECISION_ID: string }>(`SELECT decision_id FROM ${DB}.AUDIT.REMEDIATION_DECISIONS WHERE proposal_id = ? ORDER BY decided_at, decision_id LIMIT 1`, [request.proposal_id]);
    if (first?.DECISION_ID !== decisionId) throw new Error(ALREADY_DECIDED);
    const [record] = await sql(`SELECT decision_id, proposal_id, decision, final_value, comment, decided_by, decided_at FROM ${DB}.AUDIT.REMEDIATION_DECISIONS WHERE decision_id = ?`, [decisionId]);
    const updated = (await queue()).find((row) => row.proposal_id === request.proposal_id)!;
    return { mode: 'live', decision: { decision_id: decisionId, proposal_id: request.proposal_id, decision: request.decision, final_value: finalValue, comment: request.comment ?? null, decided_by: String(record.DECIDED_BY), decided_at: stamp(record.DECIDED_AT)! }, item: updated };
  },

  async ask(question) {
    const [[row], latencyMs] = await timed(() => sql<{ ROLE: string; R: string }>('SELECT CURRENT_ROLE() AS role, SNOWFLAKE.CORTEX.DATA_AGENT_RUN(?, ?, TRUE)::VARCHAR AS r', [AGENT, agentRequestBody(question)]));
    return { mode: 'live', question, ...parseAgentResponse(JSON.parse(row.R)), source: 'snowflake', role: row.ROLE ?? ROLE, latency_ms: latencyMs, recorded_latency_ms: null };
  },
};
