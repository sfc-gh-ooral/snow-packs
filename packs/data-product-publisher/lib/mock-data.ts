// Sample mode: the bundled synthetic data, recorded from a live run of sql/setup.sql with
// scripts/capture-sample.mjs. AI answers are those recorded live answers, replayed after a
// short delay and labeled "Sample AI response" in the UI.
import type { AskAnswer, Catalog, ConsumerDetail, DppData, ListingDraft, MaskPreview, PreviewTable, SemanticInfo, Tier, Usage } from './dpp-data';
import { SAMPLE_DELAY_MS, jitter, sleep } from './sample-timing';
import bundle from './mock/sample.json';

type Bundle = {
  catalog: Catalog; usage: Usage; semantic: SemanticInfo;
  mask: Record<string, MaskPreview>; listing: Record<string, ListingDraft>;
  consumers: Record<string, ConsumerDetail>; ask: Record<string, AskAnswer>;
};
const b = bundle as unknown as Bundle;
const sample = <T extends { provenance?: unknown }>(x: T, ms: number): T => ({ ...x, provenance: { source: 'sample', ms } });
const quick = async <T extends { provenance?: unknown }>(x: T) => { await sleep(250); return sample(x, 250); };

export const mockData: DppData = {
  catalog: () => quick(b.catalog),
  usage: () => quick(b.usage),
  semanticView: () => quick(b.semantic),
  async consumer(id) { const c = b.consumers[id]; return c ? quick(c) : null; },
  async maskPreview(table: PreviewTable) {
    const ms = jitter(SAMPLE_DELAY_MS.preview); await sleep(ms);
    return sample(b.mask[table], ms);
  },
  async listing(tier: Tier) { const l = b.listing[tier]; return l ? quick(l) : null; },
  async draftListing(tier: Tier) {
    const ms = jitter(SAMPLE_DELAY_MS.draft); await sleep(ms);
    return sample(b.listing[tier], ms);
  },
  async ask(tier: Tier, question: string) {
    const ms = jitter(SAMPLE_DELAY_MS.ask); await sleep(ms);
    const hit = b.ask[`${tier}|${question}`];
    if (hit) return sample(hit, ms);
    return {
      tier, question, emptyColumns: [], provenance: { source: 'sample', ms },
      text: 'Sample mode replays recorded answers to the five suggested questions only. Pick one of them, or switch to Live mode to ask anything with Cortex Analyst.',
    };
  },
};
