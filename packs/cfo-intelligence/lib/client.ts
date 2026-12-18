'use client';

// Browser-side data access. Sample mode reads the bundled capture (lib/mock/sample.json: synthetic
// rows and AI output captured from a live run, for both personas). Live mode calls the API routes,
// and a failed live call surfaces as an error: it never falls back to sample data.
import sample from '@/lib/mock/sample.json';
import { HOSTED_EXAMPLE } from '@/lib/hosted';
import { preferSample } from '@/lib/mode';
import { SAMPLE_DELAY_MS } from '@/lib/sample-timing';
import type { Answer, Commentary, Consolidated, EntityDetail, ForecastRun, Outlook, Persona, PeriodKey, Variance } from '@/lib/types';

interface SampleBundle {
  capturedAt: string;
  consolidated: Record<string, Consolidated>; entity: Record<string, EntityDetail>; variance: Record<string, Variance>;
  outlook: Record<string, Outlook>; forecast: { result: string; ms: number };
  commentary: Record<string, Commentary>; answers: Record<string, Answer[]>;
}
const S = sample as unknown as SampleBundle;
export const CAPTURED_AT = S.capturedAt;
export const sampleQuestions = (p: Persona) => (S.answers[p] ?? []).map((a) => a.question);

let modePromise: Promise<boolean> | undefined;
/** True when the server has a Snowflake connection and the reader hasn't chosen Sample. */
export function isLive(): Promise<boolean> {
  if (HOSTED_EXAMPLE) return Promise.resolve(false);
  modePromise ??= fetch('/api/mode').then((r) => r.json()).then((j) => j.mode === 'live' && !preferSample()).catch(() => false);
  return modePromise;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, init);
  const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
  if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
  return j as T;
}
const post = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const jitter = (ms: number) => ms - 800 + Math.round(Math.random() * 1600);
function pick<T>(m: Record<string, T>, key: string): T {
  const v = m[key];
  if (!v) throw new Error(`This view (${key}) isn’t in the bundled sample. Run Live mode to see it.`);
  return v;
}

export async function fetchConsolidated(persona: Persona, p: PeriodKey): Promise<Consolidated> {
  if (await isLive()) return api(`/api/data?op=consolidated&persona=${persona}&period=${p}`);
  return { ...pick(S.consolidated, `${persona}|${p}`), source: 'captured' };
}
export async function fetchEntity(persona: Persona, p: PeriodKey, entity: string): Promise<EntityDetail> {
  if (await isLive()) return api(`/api/data?op=entity&persona=${persona}&period=${p}&entity=${encodeURIComponent(entity)}`);
  return { ...pick(S.entity, `${persona}|${p}|${entity}`), source: 'captured' };
}
export async function fetchVariance(persona: Persona, p: PeriodKey): Promise<Variance> {
  if (await isLive()) return api(`/api/data?op=variance&persona=${persona}&period=${p}`);
  return { ...pick(S.variance, `${persona}|${p}`), source: 'captured' };
}
export async function fetchOutlook(persona: Persona): Promise<Outlook> {
  if (await isLive()) return api(`/api/data?op=outlook&persona=${persona}`);
  return { ...pick(S.outlook, persona), source: 'captured' };
}
export async function runForecast(persona: Persona): Promise<ForecastRun> {
  if (await isLive()) return api('/api/forecast', post({ persona }));
  if (persona !== 'cfo') throw new Error('Only the group CFO role can rerun the forecast. Switch “Viewing as” to Group CFO.');
  await wait(jitter(SAMPLE_DELAY_MS.forecast));
  return { ...S.forecast, source: 'sample' };
}
export async function draftCommentary(persona: Persona, p: PeriodKey): Promise<Commentary> {
  if (await isLive()) return api('/api/commentary', post({ persona, period: p }));
  const c = pick(S.commentary, `${persona}|${p}`);
  await wait(jitter(SAMPLE_DELAY_MS.commentary));
  return { ...c, model: 'scripted', source: 'sample' };
}
export async function ask(persona: Persona, question: string): Promise<Answer> {
  if (await isLive()) return api('/api/ask', post({ persona, question }));
  const hit = (S.answers[persona] ?? []).find((a) => a.question.toLowerCase() === question.trim().toLowerCase());
  await wait(jitter(SAMPLE_DELAY_MS.ask));
  if (!hit) return { question, text: 'This example only has scripted answers for the suggested questions. Pick one of them, or run Live mode to ask the Cortex Agent anything about the synthetic results.', latencyMs: 0, model: 'scripted', source: 'sample' };
  return { ...hit, model: 'scripted', source: 'sample' };
}
