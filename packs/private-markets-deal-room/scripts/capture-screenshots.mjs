// Screenshots for the landing page (docs/images/) and the catalog cards (docs/catalog/, 960x600 JPG),
// taken from the hosted example build (Sample mode, synthetic data only).
//   npm run build:example, serve docs/ so /snow-packs/packs/private-markets-deal-room/try/ resolves, then
//   node scripts/capture-screenshots.mjs http://127.0.0.1:8123/snow-packs/packs/private-markets-deal-room/try
import { mkdirSync, statSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = (process.argv[2] ?? 'http://127.0.0.1:8123/snow-packs/packs/private-markets-deal-room/try').replace(/\/$/, '');
mkdirSync('docs/images', { recursive: true }); mkdirSync('docs/catalog', { recursive: true });

const SHOTS = [
  ['funds', '/', 'text=Project Wren', null],
  ['deal', '/?deal=D-201', 'text=Written down', null],
  ['documents', '/documents/?file=QR_PC06_2026Q3.pdf', 'text=Management commentary', async (p) => { await p.getByRole('button', { name: /Adjusted EBITDA \(quarter\)/ }).click(); }],
  ['monitoring', '/monitoring/', 'text=Ostrem Packaging Solutions', null],
  ['company', '/monitoring/?company=PC06', 'text=EBITDA: plan and actual', null],
  ['ask', '/ask/', 'text=Try a question', async (p) => { await p.getByRole('button', { name: /missed EBITDA plan two quarters/ }).click(); await p.waitForSelector('text=Sources', { timeout: 30000 }); await p.evaluate(() => window.scrollTo(0, 0)); }],
];
const CARDS = ['funds', 'deal', 'documents', 'monitoring', 'ask'];

const browser = await chromium.launch();
async function shoot(scale, out, quality, only) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: scale, colorScheme: 'light' });
  const page = await ctx.newPage();
  for (const [name, path, wait, act] of SHOTS) {
    if (only && !only.includes(name)) continue;
    await page.goto(`${BASE}${path}`); await page.waitForSelector(wait, { timeout: 30000 });
    if (act) await act(page);
    await page.mouse.move(2, 790); await page.waitForTimeout(700);
    const file = out(name);
    await page.screenshot({ path: file, type: 'jpeg', quality });
    console.log(file, Math.round(statSync(file).size / 1024), 'KB');
  }
  await ctx.close();
}
await shoot(1.25, (n) => `docs/images/${SHOTS.findIndex((s) => s[0] === n) + 1}-${n}.jpg`, 82);
await shoot(0.75, (n) => `docs/catalog/${CARDS.indexOf(n) + 1}-${n}.jpg`, 72, CARDS);
await browser.close();
