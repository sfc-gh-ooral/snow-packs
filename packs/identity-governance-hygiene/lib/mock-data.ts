// Sample mode: every screen computed from the bundled synthetic data in lib/mock/identity.json, which
// scripts/generate-data.mjs writes from the same seed as the Live CSVs. Runs in the Next.js server for
// `npm run dev` and directly in the browser for the hosted example. Identity Agent answers are replayed
// from lib/sample/agent-answers.json, recorded from the live agent by scripts/export-sample.mjs.
import type { IdentityData } from './identity-data';
import bundle from './mock/identity.json';
import recordings from './sample/agent-answers.json';
import { SAMPLE_DELAY_MS } from './sample-timing';
import type { AccessAssignment, AgentAnswer, DecisionRecord, IdentityDetail, IdentitySummary, ModeStatus, RemediationItem, UseCaseSummary } from './types';

type Row = Record<string, unknown>;
type Proposal = Omit<RemediationItem, 'status' | 'latest_decision' | 'final_value' | 'comment' | 'decided_by' | 'decided_at'>;
type Recording = { question: string; text: string; sql: string | null; table: AgentAnswer['table']; tools: string[]; latency_ms: number };

export const SAMPLE_ACTOR = 'Sample reviewer';
const STATUS: Record<string, RemediationItem['status']> = { ACCEPT: 'ACCEPTED', EDIT: 'ACCEPTED', REJECT: 'REJECTED', ESCALATE: 'ESCALATED' };

export const normalizeQuestion = (question: string) => question.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[?.!]+$/, '');
const wait = ([low, high]: readonly [number, number]) => new Promise<void>((resolve) => setTimeout(resolve, low + Math.random() * (high - low)));

/** Sample data source. `delay` is injectable so tests run instantly; decisions live for the instance. */
export function createMockData(delay: (range: readonly [number, number]) => Promise<void> = wait): IdentityData {
  const decisions: DecisionRecord[] = [];
  const identities = bundle.identities as unknown as Row[];
  const proposals = bundle.remediation_proposals as unknown as Proposal[];
  const apps = new Map((bundle.applications as unknown as Row[]).map((row) => [row.application_id as string, row]));
  const entitlements = new Map((bundle.entitlements as unknown as Row[]).map((row) => [row.entitlement_id as string, row]));
  const answers = new Map(((recordings.answers ?? []) as Recording[]).map((answer) => [normalizeQuestion(answer.question), answer]));

  const status = (): ModeStatus => ({ active_mode: 'sample', live_available: false, live_configured: false, seed: bundle.metadata.seed, as_of_date: bundle.metadata.as_of_date, freshness: 'Fixed demonstration dataset' });

  const items = (): RemediationItem[] => {
    const latest = new Map<string, DecisionRecord>();
    for (const decision of decisions) if (!latest.has(decision.proposal_id)) latest.set(decision.proposal_id, decision);
    return proposals.map((proposal) => {
      const decision = latest.get(proposal.proposal_id);
      return { ...proposal, status: decision ? STATUS[decision.decision] : 'OPEN', latest_decision: decision?.decision ?? null, final_value: decision?.final_value ?? null, comment: decision?.comment ?? null, decided_by: decision?.decided_by ?? null, decided_at: decision?.decided_at ?? null };
    });
  };

  return {
    async status() {
      return status();
    },

    async overview() {
      await delay(SAMPLE_DELAY_MS.data);
      const all = items();
      const useCases: UseCaseSummary[] = [];
      for (const proposal of proposals) {
        if (useCases.some((row) => row.use_case === proposal.use_case)) continue;
        const rows = all.filter((item) => item.use_case === proposal.use_case);
        const count = (value: RemediationItem['status']) => rows.filter((item) => item.status === value).length;
        useCases.push({ use_case: proposal.use_case, label: proposal.use_case_label, findings: rows.length, open_count: count('OPEN'), accepted_count: count('ACCEPTED'), rejected_count: count('REJECTED'), escalated_count: count('ESCALATED'), finding_rate: rows.length / Math.max(identities.length, 1) });
      }
      return { mode: status(), identities: identities.length, access_assignments: bundle.assignments.length, critical_findings: all.filter((item) => item.severity === 'CRITICAL').length, open_findings: all.filter((item) => item.status === 'OPEN').length, use_cases: useCases };
    },

    async identities(search) {
      await delay(SAMPLE_DELAY_MS.data);
      const counts = new Map<string, number>();
      for (const item of items()) if (item.identity_id) counts.set(item.identity_id, (counts.get(item.identity_id) ?? 0) + 1);
      const needle = search?.toLowerCase();
      return identities
        .filter((row) => !needle || `${row.display_name} ${row.email}`.toLowerCase().includes(needle))
        .map((row): IdentitySummary => ({ identity_id: row.identity_id as string, display_name: row.display_name as string, email: row.email as string, department: row.department as string, title: row.title as string, lifecycle_state: row.lifecycle_state as string, finding_count: counts.get(row.identity_id as string) ?? 0 }))
        // Most-affected identities first, so Identity 360 preloads the richest example.
        .sort((a, b) => b.finding_count - a.finding_count || (a.display_name < b.display_name ? -1 : a.display_name > b.display_name ? 1 : 0));
    },

    async identity(id) {
      await delay(SAMPLE_DELAY_MS.data);
      const identity = identities.find((row) => row.identity_id === id);
      if (!identity) throw new Error('Identity not found.');
      const access: AccessAssignment[] = bundle.assignments.filter((row) => row.identity_id === id).map((row) => {
        const entitlement = entitlements.get(row.entitlement_id)!;
        return { assignment_id: row.assignment_id, application_name: apps.get(entitlement.application_id as string)!.application_name as string, entitlement_name: entitlement.entitlement_name as string, permission_code: entitlement.permission_code as string, access_level: entitlement.access_level as string, source: row.source, assigned_on: row.assigned_on, last_used_on: row.last_used_on, risk_level: entitlement.risk_level as string };
      });
      const methods = bundle.authentication_methods.filter((row) => row.identity_id === id).map(({ method, enrolled_on, last_used_on, phishing_resistant }) => ({ method, enrolled_on, last_used_on, phishing_resistant }));
      const findings = items().filter((item) => item.identity_id === id);
      return { ...(identity as unknown as Omit<IdentityDetail, 'finding_count' | 'access' | 'authentication_methods' | 'findings'>), finding_count: findings.length, access, authentication_methods: methods, findings };
    },

    async queue(useCase) {
      await delay(SAMPLE_DELAY_MS.data);
      return items().filter((item) => !useCase || item.use_case === useCase);
    },

    async decisions() {
      await delay(SAMPLE_DELAY_MS.data);
      return [...decisions].reverse();
    },

    async decide(request) {
      await delay(SAMPLE_DELAY_MS.data);
      const item = items().find((row) => row.proposal_id === request.proposal_id);
      if (!item) throw new Error('Proposal not found.');
      if (item.status !== request.expected_status) throw new Error('This proposal has already been decided. Refresh the queue before retrying.');
      if (request.decision === 'EDIT' && (!request.final_value || request.final_value === item.current_value)) throw new Error('An edit must provide a changed final value.');
      const decision: DecisionRecord = {
        decision_id: `SAMPLE-${crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`,
        proposal_id: request.proposal_id,
        decision: request.decision,
        final_value: request.final_value || (request.decision === 'ACCEPT' ? item.proposed_value : null),
        comment: request.comment ?? null,
        decided_by: SAMPLE_ACTOR,
        decided_at: new Date().toISOString(),
      };
      decisions.push(decision);
      return { mode: 'sample', decision, item: items().find((row) => row.proposal_id === request.proposal_id)! };
    },

    async ask(question) {
      const recorded = answers.get(normalizeQuestion(question));
      if (!recorded) throw new Error('Sample mode replays recorded agent answers for the suggested questions on the featured identity. Switch to Live mode to ask the Cortex Agent anything.');
      await delay(SAMPLE_DELAY_MS.ask);
      return { mode: 'sample', question: recorded.question, text: recorded.text, sql: recorded.sql, table: recorded.table, tools: recorded.tools, source: 'sample', role: null, latency_ms: null, recorded_latency_ms: recorded.latency_ms };
    },
  };
}

export const mockData = createMockData();
