// Captures landing-page screenshots (docs/images/*.png, 1440x900) from the hosted example in Sample
// mode. Serve docs/ so the example is at /snow-packs/packs/cfo-intelligence/try/ first, for example:
//   mkdir -p /tmp/serve && ln -s "$PWD/docs" /tmp/serve/snow-packs/packs/cfo-intelligence && python3 -m http.server 8731 -d /tmp/serve
// then: node scripts/capture-screenshots.mjs http://127.0.0.1:8731/snow-packs/packs/cfo-intelligence/try
import { chromium } from 'playwright';

const base = process.argv[2] ?? 'http://127.0.0.1:8731/snow-packs/packs/cfo-intelligence/try';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, colorScheme: 'light' });
const pg = await ctx.newPage();
const shot = async (name) => { await pg.mouse.move(5, 895); await pg.waitForTimeout(400); await pg.screenshot({ path: `docs/images/${name}.png` }); console.log(name); };
const go = async (path, ms = 2500) => { await pg.goto(base + path); await pg.waitForTimeout(ms); };

await go('/');
await shot('1-consolidated');
await go('/variance/');
await pg.selectOption('select >> nth=2', 'Non-interest expense');
await shot('2-expense-variance');
await go('/entity/?id=MFG-US');
await shot('3-vendor-cost-center');
await go('/entity/?id=MFG-EU');
await shot('4-fx-masking');
await go('/');
await pg.getByRole('tab', { name: 'Intercompany' }).click();
await pg.locator('text=Intercompany matches').scrollIntoViewIfNeeded();
await pg.evaluate(() => window.scrollBy(0, 120));
await shot('5-intercompany');
await go('/commentary/');
await pg.getByRole('button', { name: 'Draft commentary' }).click();
await pg.waitForSelector('textarea#draft', { timeout: 30000 });
await shot('6-commentary');
await go('/ask/');
await pg.getByRole('button', { name: 'Why did non-interest expense miss plan in Q3?' }).click();
await pg.waitForSelector('text=Supporting rows', { timeout: 30000 });
await pg.evaluate(() => window.scrollTo(0, 330));
await shot('7-ask-finance');
await go('/outlook/');
await shot('8-outlook');
await browser.close();
