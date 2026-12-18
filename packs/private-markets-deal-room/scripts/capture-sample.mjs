// Captures Sample-mode data from a running Live dev server (npm run dev with .env.local), so the
// no-account example shows the numbers, extracted fields, search results and agent answers Snowflake produced.
//   node scripts/capture-sample.mjs [http://localhost:3000] [--resume]
// Writes public/mock/. Re-run after changing sql/setup.sql. Uses the pack role only.
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';

const BASE = process.argv.slice(2).find((a) => a.startsWith('http')) ?? 'http://localhost:3000';
const OUT = 'public/mock';
const { SUGGESTED } = await import('../lib/questions.ts').catch(() => ({ SUGGESTED: null }));

async function call(op, ...args) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${BASE}/api/data`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op, args }) });
    const json = await res.json();
    if (res.ok) return json;
    if (attempt >= 3) throw new Error(`${op}(${args.join(', ')}): ${json.error}`);
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const strip = (x) => { const { source, role, ...rest } = x; return { ...rest, source: 'mock' }; };
const write = (path, obj) => writeFileSync(`${OUT}/${path}`, JSON.stringify(obj));
const key = (f) => f.replace(/\.pdf$/, '');
async function pool(items, n, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: n }, async () => { while (queue.length) await fn(queue.shift()); }));
}
const stat = (a) => { if (!a.length) return {}; const s = [...a].sort((x, y) => x - y); return { n: s.length, median: s[Math.floor(s.length / 2)], min: s[0], max: s[s.length - 1] }; };

const RESUME = process.argv.includes('--resume');
if (!RESUME) rmSync(OUT, { recursive: true, force: true });
for (const d of ['deal', 'doc', 'extract', 'company']) mkdirSync(`${OUT}/${d}`, { recursive: true });
const t = { extract: [], similar: [], ask: [] };

const overview = await call('overview'); write('overview.json', strip(overview));
for (const d of overview.pipeline) { const r = await call('deal', d.dealId); t.similar.push(r.latencyMs); write(`deal/${d.dealId}.json`, strip(r)); }
console.log(`overview and ${overview.pipeline.length} deals captured`);

const docs = await call('documents'); write('documents.json', strip(docs));
await pool(docs.docs, 6, async (d) => {
  write(`doc/${key(d.file)}.json`, strip(await call('document', d.file)));
  if (RESUME && existsSync(`${OUT}/extract/${key(d.file)}.json`)) return;
  const e = await call('reextract', d.file); t.extract.push(e.latencyMs); write(`extract/${key(d.file)}.json`, strip(e));
});
console.log(`${docs.docs.length} documents and re-extractions captured`);

const monitor = await call('monitor'); write('monitor.json', strip(monitor));
for (const r of monitor.rows) write(`company/${r.companyId}.json`, strip(await call('company', r.companyId)));
console.log(`${monitor.rows.length} companies captured`);

const questions = SUGGESTED ?? [];
const answers = [];
for (const q of questions) { const a = await call('ask', q); t.ask.push(a.latencyMs); answers.push({ question: q, ...strip(a) }); console.log(`asked: ${q} (${(a.latencyMs / 1000).toFixed(1)}s)`); }
write('ask.json', answers);
console.log('Live latency (ms):', JSON.stringify({ extract: stat(t.extract), similar: stat(t.similar), ask: stat(t.ask) }));
