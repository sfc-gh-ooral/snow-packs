// Captures the Sample-mode bundle (lib/mock/sample.json) from the running Live app, so the
// no-account example shows exactly what Live mode returned, including measured AI latencies.
// Usage: start `npm run dev` with Live settings in .env.local, then `node scripts/capture-sample.mjs [--resume]`.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const BASE = process.env.CAPTURE_BASE ?? 'http://localhost:3000';
const OUT = 'lib/mock/sample.json';
const PART = '.capture-partial.json';
const PERIODS = ['OCT-2026', 'Q3-2026', 'YTD-2026'];
const PERSONAS = ['cfo', 'uk'];
const QUESTIONS = {
  cfo: [
    'Why did non-interest expense miss plan in Q3?',
    'Is net interest income beating plan on volume or on rate this year?',
    'Which entity’s Q3 revenue is flattered by FX?',
    'Are there intercompany differences affecting consolidated revenue?',
    'Which cost centers are most over budget year to date?',
  ],
  uk: [
    'Why did non-interest expense miss plan in Q3?',
    'How did net interest income compare to budget in Q3, and why?',
    'What was Marrowind Europe’s revenue in Q3?',
  ],
};

const b = existsSync(PART) && process.argv.includes('--resume')
  ? JSON.parse(readFileSync(PART, 'utf8'))
  : { capturedAt: new Date().toISOString().slice(0, 10), consolidated: {}, entity: {}, variance: {}, outlook: {}, forecast: null, commentary: {}, answers: { cfo: [], uk: [] } };
const save = () => writeFileSync(PART, JSON.stringify(b));

async function get(path) {
  const r = await fetch(BASE + path);
  const j = await r.json();
  if (!r.ok) throw new Error(`${path}: ${j.error}`);
  return j;
}
async function post(path, body) {
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(`${path}: ${j.error}`);
  return j;
}

for (const who of PERSONAS) {
  for (const p of PERIODS) {
    const k = `${who}|${p}`;
    b.consolidated[k] ??= await get(`/api/data?op=consolidated&persona=${who}&period=${p}`);
    b.variance[k] ??= await get(`/api/data?op=variance&persona=${who}&period=${p}`);
    for (const e of b.consolidated[k].entities.filter((x) => x.ENTITY_ID !== 'ELIM')) {
      b.entity[`${k}|${e.ENTITY_ID}`] ??= await get(`/api/data?op=entity&persona=${who}&period=${p}&entity=${e.ENTITY_ID}`);
    }
    save();
    if (!b.commentary[k]) { b.commentary[k] = await post('/api/commentary', { persona: who, period: p }); console.log('commentary', k, b.commentary[k].latencyMs, 'ms'); save(); }
  }
  b.outlook[who] ??= await get(`/api/data?op=outlook&persona=${who}`);
  for (const q of QUESTIONS[who]) {
    if (b.answers[who].some((a) => a.question === q)) continue;
    const a = await post('/api/ask', { persona: who, question: q });
    b.answers[who].push(a); console.log('ask', who, a.latencyMs, 'ms', q); save();
  }
}
if (!b.forecast) { const f = await post('/api/forecast', { persona: 'cfo' }); b.forecast = { result: f.result, ms: f.ms }; }
// The forecast rerun rewrites RUN_AT; capture the outlook after it so the timestamps agree.
b.outlook.cfo = await get('/api/data?op=outlook&persona=cfo');
b.outlook.uk = await get('/api/data?op=outlook&persona=uk');

const text = JSON.stringify(b).replace(new RegExp(process.env.SNOWFLAKE_USERNAME || '<none>', 'gi'), '<YOUR_USER>');
writeFileSync(OUT, text);
console.log(`Wrote ${OUT} (${(text.length / 1024).toFixed(0)} KB)`);
