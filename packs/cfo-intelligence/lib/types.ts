// Shared types and period/persona definitions for Sample and Live mode.

export type Source = 'live' | 'captured' | 'sample';
export type PeriodKey = 'OCT-2026' | 'Q3-2026' | 'YTD-2026';
export type Persona = 'cfo' | 'uk';

export const PERIODS: { key: PeriodKey; label: string; short: string; from: string; to: string }[] = [
  { key: 'OCT-2026', label: 'October 2026', short: 'Oct', from: '2026-10-01', to: '2026-10-01' },
  { key: 'Q3-2026', label: 'Q3 2026 (Jul to Sep)', short: 'Q3', from: '2026-07-01', to: '2026-09-01' },
  { key: 'YTD-2026', label: 'Year to date (Jan to Oct)', short: 'YTD', from: '2026-01-01', to: '2026-10-01' },
];
export const DEFAULT_PERIOD: PeriodKey = 'Q3-2026';
export const period = (k: PeriodKey) => PERIODS.find((p) => p.key === k) ?? PERIODS[1];
export const isPeriod = (k: unknown): k is PeriodKey => PERIODS.some((p) => p.key === k);

export const PERSONAS: { key: Persona; label: string; role: string; scope: string }[] = [
  { key: 'cfo', label: 'Group CFO', role: 'CFO_INTEL_ROLE', scope: 'All five entities and eliminations' },
  { key: 'uk', label: 'UK controller', role: 'CFO_INTEL_UK_ROLE', scope: 'Marrowind Bank UK plc only (row access policy)' },
];
export const isPersona = (k: unknown): k is Persona => k === 'cfo' || k === 'uk';

export const REPORT_LINES = ['Net interest income', 'Non-interest income', 'Non-interest expense', 'Provision for credit losses'] as const;

export interface Entity { ENTITY_ID: string; ENTITY_NAME: string; CURRENCY: string }

/** One P&L report line for one entity, USD. Signed: revenue +, expense -. */
export interface PlCell { REPORT_LINE: string; ENTITY_ID: string; ACTUAL: number; BUDGET: number; ACTUAL_CC: number }
export interface TrendPoint { MONTH: string; ACTUAL: number; BUDGET: number }
export interface BsCell { REPORT_LINE: string; ACCOUNT: string; ACCOUNT_NAME: string; ENTITY_ID: string; AMOUNT: number }
export interface IcRow { MONTH: string; SELLER_NAME: string; BUYER_NAME: string; DOCUMENT_ID: string; NOTE: string | null;
  SELLER_AMOUNT: number; BUYER_AMOUNT: number; MATCHED_AMOUNT: number; DIFFERENCE: number; STATUS: string }

export interface Consolidated {
  period: PeriodKey; persona: Persona; entities: Entity[]; pl: PlCell[]; trend: TrendPoint[];
  bsMonth: string; bs: BsCell[]; ic: IcRow[]; source: Source; latencyMs?: number;
}

export interface CcRow { COST_CENTER_ID: string; COST_CENTER_NAME: string; VENDOR: string | null; REPORT_LINE: string;
  ACTUAL: number; BUDGET: number; ACTUAL_CC: number; FTE_ACTUAL: number | null; FTE_BUDGET: number | null }
export interface EntityDetail { period: PeriodKey; persona: Persona; entity: Entity; rows: CcRow[]; months: TrendPoint[]; source: Source }

/** One variance line: entity x cost center x account, USD. VAR = favorable (+) / unfavorable (-). */
export interface VarRow { ENTITY_ID: string; ENTITY_NAME: string; COST_CENTER_ID: string; COST_CENTER_NAME: string; VENDOR: string | null;
  ACCOUNT: string; ACCOUNT_NAME: string; REPORT_LINE: string; ACTUAL: number; BUDGET: number; VAR: number; VAR_CC: number; FX: number }
export interface NiiRow { ENTITY_ID: string; ENTITY_NAME: string; PRODUCT: string; VOLUME: number; RATE: number;
  AVG_BALANCE_M: number; BUDGET_BALANCE_M: number; AVG_RATE: number; BUDGET_RATE: number }
export interface Variance { period: PeriodKey; persona: Persona; rows: VarRow[]; nii: NiiRow[]; source: Source }

export interface OutlookRow { ENTITY_ID: string; ENTITY_NAME: string; REPORT_LINE: string; YTD: number; FCST: number; OUTLOOK: number; BUDGET: number; Q2_OPEN: number }
export interface Outlook { persona: Persona; rows: OutlookRow[]; run: { RUN_AT: string; LINES: number } ; source: Source }
export interface ForecastRun { result: string; ms: number; source: Source }

export interface FactLine { key: string; text: string }
export interface Commentary {
  period: PeriodKey; persona: Persona; facts: FactLine[]; draft: string; check: { figure: string; ok: boolean }[];
  model: string; latencyMs: number; source: Source;
}
export interface Answer { question: string; text: string; sql?: string; columns?: string[]; rows?: string[][]; latencyMs: number; model: string; source: Source }
