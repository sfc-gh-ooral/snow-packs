// The data interface every screen uses. Two implementations: mock-data.ts (bundled synthetic data,
// also used by the hosted example) and live-data.ts (Snowflake, server only). Same shapes, so screens
// don't know which is on.
import type { AgentAnswer, DecisionCreate, DecisionRecord, DecisionResponse, IdentityDetail, IdentitySummary, ModeStatus, Overview, RemediationItem } from './types';

export interface IdentityData {
  status(): Promise<ModeStatus>;
  overview(): Promise<Overview>;
  identities(search?: string): Promise<IdentitySummary[]>;
  identity(id: string): Promise<IdentityDetail>;
  queue(useCase?: string): Promise<RemediationItem[]>;
  decisions(): Promise<DecisionRecord[]>;
  decide(request: DecisionCreate): Promise<DecisionResponse>;
  ask(question: string): Promise<AgentAnswer>;
}
