// No-account implementation of DealData. Runs in the browser, both in `npm run dev` Sample mode
// and in the static /try/ export. It serves results captured from a Live run of sql/setup.sql
// (scripts/capture-sample.mjs), so the numbers, extracted fields and AI text match what Snowflake produced.
// AI outputs are labeled "Sample AI response" in the UI and wait about as long as a real call.
import { SAMPLE_DELAY_MS } from './sample-timing';
import type { AskAnswer, CompanyDetail, DealData, DealDetail, DocDetail, DocList, Extraction, Monitor, Overview } from './types';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const cache = new Map<string, Promise<unknown>>();

function get<T>(path: string): Promise<T> {
  let p = cache.get(path) as Promise<T> | undefined;
  if (!p) {
    p = fetch(`${BASE}/mock/${path}`).then((r) => { if (!r.ok) throw new Error(`Sample file missing: ${path}`); return r.json() as Promise<T>; });
    cache.set(path, p); p.catch(() => cache.delete(path));
  }
  return p;
}
const think = (ms: number) => new Promise((r) => setTimeout(r, ms * (0.85 + Math.random() * 0.3)));
const mock = <T extends object>(x: T): T => ({ ...x, source: 'mock', latencyMs: undefined });
const key = (file: string) => file.replace(/\.pdf$/, '');
function normalize(q: string) { return q.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim(); }

export const mockData: DealData = {
  async overview() { return mock(await get<Overview>('overview.json')); },
  async deal(id) {
    const [d] = await Promise.all([get<DealDetail>(`deal/${id}.json`).catch(() => null), think(SAMPLE_DELAY_MS.similar)]);
    return d && mock(d);
  },
  async documents() { return mock(await get<DocList>('documents.json')); },
  async document(file) { const d = await get<DocDetail>(`doc/${key(file)}.json`).catch(() => null); return d && mock(d); },
  async reextract(file) {
    const [d, doc] = await Promise.all([get<Extraction>(`extract/${key(file)}.json`), get<DocDetail>(`doc/${key(file)}.json`), think(SAMPLE_DELAY_MS.extract)]);
    return mock({ ...d, parsedChars: doc.parsedChars, chunks: doc.chunks });
  },
  async upload() {
    await think(600);
    throw new Error('Uploading runs AI_EXTRACT and AI_PARSE_DOCUMENT in your Snowflake account, so it needs Live mode. In this sample, pick a document from the list instead.');
  },
  async monitor() { return mock(await get<Monitor>('monitor.json')); },
  async company(id) { const d = await get<CompanyDetail>(`company/${id}.json`).catch(() => null); return d && mock(d); },
  async ask(question) {
    const [answers] = await Promise.all([get<(AskAnswer & { question: string })[]>('ask.json'), think(SAMPLE_DELAY_MS.ask)]);
    const hit = answers.find((a) => normalize(a.question) === normalize(question));
    if (hit) return mock(hit);
    return { source: 'mock', tools: [], citations: [], text: 'This sample only has recorded answers for the suggested questions. Pick one of them, or run the app in Live mode to ask anything: the Cortex Agent answers from the DEAL_ROOM_SV semantic view (Cortex Analyst) and the DOC_SEARCH service over every document (Cortex Search).' };
  },
};
