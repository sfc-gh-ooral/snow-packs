// Shared shapes for both data sources (mock-data.ts and live-data.ts), so screens don't know which is on.
export type Mode = 'sample' | 'live';
export type DecisionType = 'ACCEPT' | 'EDIT' | 'REJECT' | 'ESCALATE';

export interface ModeStatus {
  active_mode: Mode;
  live_available: boolean;
  live_configured: boolean;
  seed: number;
  as_of_date: string;
  freshness: string;
}

export interface UseCaseSummary {
  use_case: string;
  label: string;
  findings: number;
  open_count: number;
  accepted_count: number;
  rejected_count: number;
  escalated_count: number;
  finding_rate: number;
}

export interface Overview {
  mode: ModeStatus;
  identities: number;
  access_assignments: number;
  critical_findings: number;
  open_findings: number;
  use_cases: UseCaseSummary[];
}

export interface IdentitySummary {
  identity_id: string;
  display_name: string;
  email: string;
  department: string;
  title: string;
  lifecycle_state: string;
  finding_count: number;
}

export interface AccessAssignment {
  assignment_id: string;
  application_name: string;
  entitlement_name: string;
  permission_code: string;
  access_level: string;
  source: string;
  assigned_on: string;
  last_used_on: string;
  risk_level: string;
}

export interface AuthenticationMethod {
  method: string;
  enrolled_on: string;
  last_used_on: string;
  phishing_resistant: boolean;
}

export interface RemediationItem {
  proposal_id: string;
  use_case: string;
  use_case_label: string;
  object_type: string;
  object_id: string;
  object_name: string;
  identity_id: string | null;
  current_value: string;
  proposed_value: string;
  evidence: string;
  confidence: number;
  owner_name: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  opened_on: string;
  sla_due_on: string;
  sla_state: 'DUE' | 'OVERDUE';
  status: 'OPEN' | 'ACCEPTED' | 'REJECTED' | 'ESCALATED';
  latest_decision: DecisionType | null;
  final_value: string | null;
  comment: string | null;
  decided_by: string | null;
  decided_at: string | null;
}

export interface IdentityDetail extends IdentitySummary {
  manager_name: string;
  joined_on: string;
  left_on: string | null;
  access: AccessAssignment[];
  authentication_methods: AuthenticationMethod[];
  findings: RemediationItem[];
}

export interface DecisionRecord {
  decision_id: string;
  proposal_id: string;
  decision: DecisionType;
  final_value: string | null;
  comment: string | null;
  decided_by: string;
  decided_at: string;
}

export interface DecisionCreate {
  proposal_id: string;
  decision: DecisionType;
  final_value?: string;
  comment?: string;
  request_id: string;
  expected_status: 'OPEN';
}

export interface DecisionResponse {
  mode: Mode;
  decision: DecisionRecord;
  item: RemediationItem;
}

export interface AgentAnswer {
  mode: Mode;
  question: string;
  text: string;
  sql: string | null;
  table: { columns: string[]; rows: (string | number | null)[][] } | null;
  tools: string[];
  source: 'sample' | 'snowflake';
  role: string | null;
  latency_ms: number | null;
  recorded_latency_ms: number | null;
}
