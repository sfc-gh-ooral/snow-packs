// Records Sample mode from a live run. Start the app in Live mode (`npm run dev` with .env.local
// set, right after sql/setup.sql), then run `npm run capture-sample`. Every screen's data, one
// AI-drafted letter per client and an agent answer per client for each suggested question are
// written to lib/mock/sample.json with their measured live latencies. --resume keeps answers
// already recorded and only fetches the missing ones.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const OUT = 'lib/mock/sample.json';
const CLIENTS = ['C01', 'C02', 'C03', 'C04', 'C05', 'C06'];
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
const out = { firm: null, clients: {}, letters: prev.letters ?? {}, delivery: {}, ask: prev.ask ?? {} };
const save = () => writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');

out.firm = await call('firm');
for (const c of CLIENTS) out.clients[c] = await call('client', c);
for (const c of CLIENTS) out.delivery[c] = await call('delivery', c);
save();
console.log('screens recorded');
await Promise.all(CLIENTS.map(async (c) => { if (!out.letters[c]) out.letters[c] = await call('draftLetter', c); console.log(`letter ${c} ${(out.letters[c].provenance.ms / 1000).toFixed(1)}s`); }));
save();
for (const q of QUESTIONS) {
  await Promise.all(CLIENTS.map(async (c) => {
    const key = `${c}|${q}`;
    if (out.ask[key]) return;
    out.ask[key] = await call('ask', c, q);
    console.log(`${c} ${(out.ask[key].provenance.ms / 1000).toFixed(1)}s  ${q}`);
  }));
  save();
}
console.log(`Wrote ${OUT}`);
