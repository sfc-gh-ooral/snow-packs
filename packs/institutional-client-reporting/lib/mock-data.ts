// Sample mode: the bundled synthetic data, recorded from a live run of sql/setup.sql with
// scripts/capture-sample.mjs. AI answers are those recorded live answers, replayed after a short
// delay and labeled "Sample AI response" in the UI. Approving a letter is simulated in memory.
import type { AskAnswer, ClientId, ClientReport, Delivery, Firm, IcrData, Letter } from './icr-data';
import { SAMPLE_DELAY_MS, jitter, sleep } from './sample-timing';
import bundle from './mock/sample.json';

type Bundle = {
  firm: Firm; clients: Record<string, ClientReport>; letters: Record<string, Letter>;
  delivery: Record<string, Delivery>; ask: Record<string, AskAnswer>;
};
const b = bundle as unknown as Bundle;
const sample = <T extends object>(x: T, ms: number): T => ({ ...x, provenance: { source: 'sample', ms } });
const quick = async <T extends object>(x: T) => { await sleep(250); return sample(x, 250); };

// What this browser session has done in Sample mode: drafted and approved letters.
const drafted = new Map<ClientId, Letter>();

export const mockData: IcrData = {
  async firm() {
    const f: Firm = structuredClone(b.firm);
    for (const [id, l] of drafted) {
      const r = f.reports.find((x) => x.clientId === id);
      if (r && l.status === 'Approved' && r.stage !== 'Delivered') Object.assign(r, { stage: 'Approved', stageEntered: l.approvedAt, daysInStage: 0, waitingOn: 'Scheduled delivery' });
    }
    return quick(f);
  },
  client: (id) => quick(b.clients[id]),
  async letter(id) { const l = drafted.get(id); return l ? quick(l) : null; },
  async draftLetter(id) {
    const ms = jitter(SAMPLE_DELAY_MS.draft); await sleep(ms);
    const l = sample({ ...b.letters[id], status: 'Draft' as const, approvedAt: null }, ms);
    drafted.set(id, l);
    return l;
  },
  async approveLetter(id, draftId) {
    const ms = jitter(SAMPLE_DELAY_MS.approve); await sleep(ms);
    const cur = drafted.get(id);
    if (!cur || cur.draftId !== draftId || cur.status !== 'Draft') throw new Error('Draft not found, or already approved');
    const l = sample({ ...cur, status: 'Approved' as const, approvedAt: `${b.firm.asOf} ${new Date().toTimeString().slice(0, 5)}` }, ms);
    drafted.set(id, l);
    return l;
  },
  async delivery(id) { const ms = jitter(SAMPLE_DELAY_MS.delivery); await sleep(ms); return sample(b.delivery[id], ms); },
  async ask(id, question) {
    const ms = jitter(SAMPLE_DELAY_MS.ask); await sleep(ms);
    const hit = b.ask[`${id}|${question}`];
    if (hit) return sample(hit, ms);
    return {
      clientId: id, question, provenance: { source: 'sample', ms },
      text: 'Sample mode replays recorded answers to the suggested questions only. Pick one of them, or switch to Live mode to ask anything with Cortex Analyst.',
    };
  },
};
