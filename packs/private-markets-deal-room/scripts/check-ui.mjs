// Clicks through every screen and AI action, and fails on console errors or sideways scroll at 390 px.
//   node scripts/check-ui.mjs http://localhost:3000            (dev server, Live or Sample)
//   node scripts/check-ui.mjs http://127.0.0.1:8123/<repo>/try  (hosted example build)
import { chromium } from 'playwright';

const BASE = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '');
const SAMPLE = process.argv.includes('--sample');
const browser = await chromium.launch();
const problems = [];
for (const [w, h, dark] of [[1440, 900, false], [390, 844, false], [390, 844, true]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: dark ? 'dark' : 'light' });
  if (SAMPLE) await ctx.addInitScript(() => localStorage.setItem('pmdr-mode', 'sample'));
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${w}px console: ${m.text()} ${m.location()?.url ?? ''}`); });
  page.on('pageerror', (e) => problems.push(`${w}px pageerror: ${e.message}`));
  const overflow = async (name) => {
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    if (sw > w + 1) problems.push(`${w}px ${name}: page is ${sw}px wide`);
  };
  const go = async (path, wait) => { await page.goto(`${BASE}${path}`); await page.waitForSelector(wait, { timeout: 60000 }); };

  await go('/', 'text=Growth Buyout Fund III'); await overflow('funds');
  await page.getByRole('button', { name: /Project Wren/ }).click();
  await page.waitForSelector('text=Similar past deals', { timeout: 60000 });
  if (!(await page.locator('text=Written down').count())) problems.push(`${w}px: Wren drawer shows no write-down`);
  await overflow('deal drawer'); await page.keyboard.press('Escape');

  await go('/documents/?file=TS_PC07.pdf', 'text=Max total net leverage'); await overflow('documents');
  if (w > 400) {
    await page.getByRole('button', { name: 'Re-extract' }).click();
    await page.waitForSelector('text=fields identical', { timeout: 90000 });
  }

  await go('/monitoring/', 'text=Ostrem Packaging Solutions'); await overflow('monitoring');
  await page.locator('tr', { hasText: 'Brenvale Dental Partners' }).click();
  await page.waitForSelector('text=EBITDA: plan and actual', { timeout: 60000 });
  await overflow('company drawer'); await page.keyboard.press('Escape');

  await go('/ask/', 'text=Try a question'); await overflow('ask');
  if (w > 400) {
    await page.getByRole('button', { name: /missed EBITDA plan two quarters/ }).click();
    await page.waitForSelector('text=Sources', { timeout: 120000 });
    await overflow('ask answer');
  }
  await ctx.close();
}
await browser.close();
console.log(problems.length ? problems.join('\n') : 'UI check passed');
process.exit(problems.length ? 1 : 0);
