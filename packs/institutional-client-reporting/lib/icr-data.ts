// The one interface every screen uses. lib/mock-data.ts (bundled synthetic data, recorded from a
// live run) and lib/live-data.ts (Snowflake) both implement it.

/** Where a result came from and how long it took. */
export type Provenance = { source: 'live' | 'sample'; ms: number };
export type Cell = string | number | boolean | null;

export const CLIENT_IDS = ['C01', 'C02', 'C03', 'C04', 'C05', 'C06'] as const;
export type ClientId = (typeof CLIENT_IDS)[number];
export const isClientId = (c: unknown): c is ClientId => CLIENT_IDS.includes(c as ClientId);
export const CLIENT_ROLE = (c: ClientId) => `ICR_CLIENT_${c}`;
export const CLIENT_SHARE = (c: ClientId) => `ICR_${c}_SHARE`;

export type ClientInfo = { clientId: ClientId; clientName: string; clientType: string };

export type MandateRow = {
  mandateId: string; clientId: ClientId; clientName: string; clientType: string; mandateName: string; strategy: string;
  benchmark: string; mvUsd: number; qtdPort: number; qtdBench: number; ytdPort: number; ytdBench: number;
  breaches: number; feeExceptions: number;
};
export type LimitRow = { mandateId: string; limitType: string; subject: string; maxPct: number; actualPct: number; isBreach: boolean };
export type FeeRow = {
  invoiceId: string; mandateId: string; clientId: ClientId; quarter: string; aumUsd: number; schedule: string;
  breaksApplied: string; breaksContract: string; billedUsd: number; expectedUsd: number; differenceUsd: number; isException: boolean;
};
export type ReportRow = {
  clientId: ClientId; clientName: string; quarter: string; stage: string; stageEntered: string; daysInStage: number;
  slaDays: number; ownerTeam: string; waitingOn: string | null;
};
export type Firm = {
  firm: string; asOf: string; perfEnd: string; quarter: string;
  clients: ClientInfo[]; mandates: MandateRow[]; limits: LimitRow[]; fees: FeeRow[]; reports: ReportRow[];
  aumByMonth: { month: string; aumUsd: number }[];
  provenance: Provenance;
};

export type Period = { period: '1M' | 'QTD' | 'YTD'; port: number; bench: number };
export type SectorEffect = { sector: string; portWeight: number; benchWeight: number; allocation: number; selection: number };
export type Contribution = { securityName: string; sector: string; portWeight: number; benchWeight: number; ret: number; active: number };
export type Holding = { securityName: string; assetClass: string; sector: string; quantity: number; price: number; mvUsd: number; portWeight: number; benchWeight: number };
export type Txn = { id: string; date: string; securityName: string; side: string; quantity: number; price: number; amountUsd: number; reason: string };
export type Invoice = { invoiceId: string; quarter: string; invoiceDate: string; aumUsd: number; schedule: string; billedUsd: number };
export type Mandate = {
  mandateId: string; mandateName: string; strategy: string; benchmark: string; inception: string; mvUsd: number;
  periods: Period[]; monthly: { month: string; port: number; bench: number; mvUsd: number }[];
  growth: { date: string; port: number; bench: number }[];
  sectors: SectorEffect[]; contributions: Contribution[]; holdings: Holding[]; transactions: Txn[];
  flows: { date: string; amountUsd: number; type: string }[]; invoices: Invoice[];
};
export type ClientReport = {
  clientId: ClientId; clientName: string; role: string; clientsVisible: number; asOf: string;
  mandates: Mandate[]; provenance: Provenance;
};

export type Fact = { label: string; value: string };
export type Letter = {
  draftId: string; clientId: ClientId; quarter: string; createdAt: string; model: string; text: string;
  facts: Fact[]; status: 'Draft' | 'Approved'; approvedAt: string | null; provenance?: Provenance;
};

export type ShareObject = { view: string; firmRows: number; clientRows: number; firmClients: number; clientClients: number };
export type Delivery = {
  clientId: ClientId; clientName: string; share: string; role: string; createdOn: string | null; consumerAccounts: string;
  grants: { privilege: string; grantedOn: string; name: string }[]; objects: ShareObject[];
  preview: { view: string; columns: string[]; rows: Cell[][] }[];
  provenance: Provenance;
};

export type AskAnswer = {
  clientId: ClientId; question: string; text: string; sql?: string;
  table?: { columns: string[]; rows: Cell[][] }; provenance: Provenance;
};

export interface IcrData {
  firm(): Promise<Firm>;
  client(id: ClientId): Promise<ClientReport>;
  letter(id: ClientId): Promise<Letter | null>;
  draftLetter(id: ClientId): Promise<Letter>;
  approveLetter(id: ClientId, draftId: string): Promise<Letter>;
  delivery(id: ClientId): Promise<Delivery>;
  ask(id: ClientId, question: string): Promise<AskAnswer>;
}
