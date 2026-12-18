// The one interface every screen uses. lib/mock-data.ts (bundled synthetic data) and
// lib/live-data.ts (Snowflake) both implement it.

export type Tier = 'Basic' | 'Standard' | 'Premium';
export const TIERS: Tier[] = ['Basic', 'Standard', 'Premium'];
export const isTier = (t: unknown): t is Tier => TIERS.includes(t as Tier);

/** Where a result came from and how long it took. */
export type Provenance = { source: 'live' | 'sample'; ms: number };

export type TierInfo = {
  tier: Tier; rank: number; databaseRole: string; shareName: string; listPriceUsd: number;
  description: string; tables: number; columns: number; consumers: number;
};
export type ColumnInfo = { column: string; dataType: string; minTier: Tier; description: string };
export type TableInfo = {
  table: string; displayName: string; minTier: Tier; cadence: string; grain: string; description: string;
  latestDate: string | null; rowCount: number; columns: ColumnInfo[];
};
export type ShareInfo = { name: string; tier: Tier; createdOn: string; consumerAccounts: number; grants: string[] };
export type Entitlement = { consumerId: string; consumerName: string; tier: Tier; table: string; access: 'Full' | 'Partial' | 'None' };

export type Catalog = {
  asOf: string; provider: string; product: string;
  tiers: TierInfo[]; tables: TableInfo[]; shares: ShareInfo[]; entitlements: Entitlement[];
  provenance: Provenance;
};

export const PREVIEW_TABLES = ['FUNDAMENTALS_QUARTERLY', 'ESG_SCORES', 'DAILY_PRICES', 'CREDIT_EVENTS'] as const;
export type PreviewTable = (typeof PREVIEW_TABLES)[number];
export type Cell = string | number | boolean | null;
export type TierRows = { tier: Tier; role: string; columns: string[]; rows: Cell[][]; rowCount: number | null; error?: string };
export type MaskPreview = { table: PreviewTable; tiers: TierRows[]; provenance: Provenance };

export type SemanticInfo = {
  name: string; comment: string;
  tables: string[]; dimensions: string[]; facts: string[]; metrics: string[];
  provenance: Provenance;
};

export type ListingDraft = {
  tier: Tier; title: string; subtitle: string; description: string; sampleQuestions: string[];
  model: string; createdAt: string; provenance?: Provenance;
};

export type AskAnswer = {
  tier: Tier; question: string; text: string; sql?: string;
  table?: { columns: string[]; rows: Cell[][] };
  emptyColumns: string[]; provenance: Provenance;
};

export type ConsumerSummary = {
  consumerId: string; consumerName: string; tier: Tier; region: string; segment: string;
  customerSince: string; renewalDate: string; annualFeeUsd: number; daysToRenewal: number;
  reads30d: number; priorAvg30d: number; changePct: number | null; maskedReads30d: number; maskedColumns: string | null;
};
export type Signal = { signal: 'Upsell' | 'Churn risk' | 'Unused table' | 'Concentration'; subjectId: string; subject: string; evidence: string; valueUsd: number | null };
export type ColumnUsage = { table: string; column: string; minTier: Tier; reads90d: number; maskedReads90d: number; consumers90d: number; lastRead: string | null };
export type RegionUsage = { region: string; table: string; reads90d: number; sharePct: number };
export type WeeklyPoint = { week: string; [table: string]: string | number };

export type Usage = {
  asOf: string; consumers: ConsumerSummary[]; signals: Signal[]; columns: ColumnUsage[];
  regions: RegionUsage[]; weekly: WeeklyPoint[]; provenance: Provenance;
};
export type ConsumerDetail = {
  consumer: ConsumerSummary; weekly: WeeklyPoint[];
  topColumns: { table: string; column: string; minTier: Tier; reads30d: number; masked: boolean }[];
  provenance: Provenance;
};

export const CONSUMER_ID = /^C\d{2}$/;

export interface DppData {
  catalog(): Promise<Catalog>;
  maskPreview(table: PreviewTable): Promise<MaskPreview>;
  semanticView(): Promise<SemanticInfo>;
  listing(tier: Tier): Promise<ListingDraft | null>;
  draftListing(tier: Tier): Promise<ListingDraft>;
  ask(tier: Tier, question: string): Promise<AskAnswer>;
  usage(): Promise<Usage>;
  consumer(id: string): Promise<ConsumerDetail | null>;
}
