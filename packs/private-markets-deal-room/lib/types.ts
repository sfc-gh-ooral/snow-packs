// Shapes shared by the sample and live data sources.
export type Source = 'mock' | 'snowflake';
export interface Provenance { source: Source; latencyMs?: number; role?: string }

export interface FundMetric {
  fundId: string; fundName: string; vintage: number; strategy: string; status: string; lpCount: number;
  commitment: number; called: number; unfunded: number; distributed: number; nav: number; dpi: number; tvpi: number; netIrr: number | null;
}
export interface Deal {
  dealId: string; project: string; target: string; sector: string; stage: string; fundId: string; ev: number; entryMultiple: number;
  enteredDate: string; statusDate: string; equityCheck: number; sectorPctIfClosed: number; sectorLimit: number; memoFile: string | null;
}
export interface Exposure { fundId: string; fundName: string; sector: string; holdings: number; cost: number; pct: number; limit: number; overLimit: boolean }
export interface Overview extends Provenance {
  funds: FundMetric[];
  nav: { quarter: string; F2: number | null; F3: number | null; F4: number | null }[];
  pipeline: Deal[];
  exposure: Exposure[];
  alerts: { breaches: number; missedTwice: number; watch: number };
}

export interface Box { page: number; upperLeft: [number, number]; lowerRight: [number, number] }
export interface ExtractedField { key: string; label: string; value: string; boxes: Box[] }
export interface DocMeta { file: string; docType: string; title: string; companyId: string; company: string; dealId: string; fundId: string; quarter: string; date: string }
export interface DocList extends Provenance { docs: DocMeta[] }
export interface DocDetail extends Provenance { meta: DocMeta; fields: ExtractedField[]; parsedChars: number; chunks: number; extractedAt: string }
export interface Extraction extends Provenance { fields: ExtractedField[]; file: string; stage: string; error?: string | null; parsedChars?: number; chunks?: number }

export interface SimilarDeal { file: string; dealId: string; project: string; target: string; score: number; outcome: string; snippet: string }
export interface DealDetail extends Provenance { deal: Deal; fields: ExtractedField[]; similar: SimilarDeal[] }

export interface MonitorRow {
  companyId: string; company: string; fundId: string; fundName: string; sector: string; cost: number; fairValue: number;
  testQuarter: string; netLeverage: number; maxLeverage: number; coverage: number; minCoverage: number;
  leverageHeadroom: number; coverageHeadroom: number; covenantStatus: 'BREACH' | 'WATCH' | 'OK';
  lastVsPlan: number | null; priorVsPlan: number | null; planStatus: 'MISSED TWICE' | 'MISSED ONCE' | 'ON PLAN';
  severity: number; reportFile: string; termSheetFile: string; commentary: string;
}
export interface Monitor extends Provenance { rows: MonitorRow[]; accuracy: { reports: number; exact: number } }
export interface KpiPoint { quarter: string; planEbitda: number; actualEbitda: number | null; planRevenue: number; actualRevenue: number | null; vsPlan: number | null; source: string; file: string | null }
export interface CompanyDetail extends Provenance { row: MonitorRow; description: string; hq: string; invested: string; kpis: KpiPoint[]; netDebt: number; ltmEbitda: number; ltmInterest: number }

export interface Citation { file: string; title: string }
export interface AskAnswer extends Provenance { text: string; sql?: string; columns?: string[]; rows?: (string | number | null)[][]; tools: string[]; citations: Citation[] }

export interface DealData {
  overview(): Promise<Overview>;
  deal(id: string): Promise<DealDetail | null>;
  documents(): Promise<DocList>;
  document(file: string): Promise<DocDetail | null>;
  reextract(file: string): Promise<Extraction>;
  upload(name: string, base64: string, docType: string): Promise<Extraction>;
  monitor(): Promise<Monitor>;
  company(id: string): Promise<CompanyDetail | null>;
  ask(question: string): Promise<AskAnswer>;
}

export const DOC_TYPES = ['Quarterly report', 'Term sheet', 'Deal memo'] as const;
export const FIELD_LABELS: Record<string, [string, string][]> = {
  'Quarterly report': [['company', 'Company'], ['quarter_end', 'Quarter end'], ['revenue', 'Revenue (quarter)'], ['ebitda', 'Adjusted EBITDA (quarter)'], ['ltm_ebitda', 'LTM adjusted EBITDA'],
    ['net_debt', 'Net debt'], ['cash', 'Cash'], ['ltm_interest', 'LTM cash interest'], ['headcount', 'Headcount'], ['commentary', 'Management commentary']],
  'Term sheet': [['borrower', 'Borrower'], ['term_loan', 'Term loan'], ['revolver', 'Revolver'], ['maturity', 'Maturity'], ['pricing', 'Pricing'],
    ['max_net_leverage', 'Max total net leverage'], ['min_interest_coverage', 'Min interest coverage'], ['equity_cure', 'Equity cure']],
  'Deal memo': [['project', 'Project'], ['target', 'Target'], ['sector', 'Sector'], ['enterprise_value', 'Enterprise value'], ['entry_multiple', 'Entry multiple'],
    ['leverage', 'Leverage at close'], ['equity', 'Equity investment'], ['thesis', 'Thesis'], ['key_risks', 'Key risks']],
};
