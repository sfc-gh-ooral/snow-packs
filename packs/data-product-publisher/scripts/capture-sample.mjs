// Records Sample mode from a live run. Start the app in Live mode (`npm run dev` with .env.local
// set, after sql/setup.sql), then run `npm run capture-sample`. Every screen's data, the three
// listing drafts and an agent answer per tier for each suggested question are written to
// lib/mock/sample.json, with their measured live latencies. Pass --resume to keep answers
// already recorded and only fetch the missing ones.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const OUT = 'lib/mock/sample.json';
const TIERS = ['Basic', 'Standard', 'Premium'];
const TABLES = ['FUNDAMENTALS_QUARTERLY', 'ESG_SCORES', 'DAILY_PRICES', 'CREDIT_EVENTS'];
const QUESTIONS = [...readFileSync('lib/questions.ts', 'utf8').matchAll(/^\s+'([^']+)',$/gm)].map((m) => m[1]);
const resume = process.argv.includes('--resume');

async function call(op, ...args) {
  const res = await fetch(`${BASE}/api/data`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op, args }) });
  const json = await res.json();
  if (!res.ok) throw new Error(`${op}(${args.join(', ')}): ${json.error}`);
  if (json.provenance?.source !== 'live') throw new Error(`${op} did not run live; is .env.local set?`);
  return json;
}

const prev = resume && existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
const out = { catalog: null, usage: null, semantic: null, mask: {}, listing: {}, consumers: {}, ask: prev.ask ?? {} };
const save = () => writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');

out.catalog = await call('catalog');
out.usage = await call('usage');
out.semantic = await call('semanticView');
for (const t of TABLES) out.mask[t] = await call('maskPreview', t);
for (const c of out.usage.consumers) out.consumers[c.consumerId] = await call('consumer', c.consumerId);
for (const t of TIERS) out.listing[t] = prev.listing?.[t] && resume ? prev.listing[t] : await call('draftListing', t);
save();
console.log('screens and listing drafts recorded');

for (const q of QUESTIONS) {
  await Promise.all(TIERS.map(async (t) => {
    const key = `${t}|${q}`;
    if (out.ask[key]) return;
    out.ask[key] = await call('ask', t, q);
    console.log(`${t.padEnd(8)} ${(out.ask[key].provenance.ms / 1000).toFixed(1)}s  ${q}`);
  }));
  save();
}
console.log(`Wrote ${OUT}`);
