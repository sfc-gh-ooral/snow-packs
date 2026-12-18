// Captures the landing-page screenshots (docs/images/*.png, 1440x900) and the catalog card
// previews (docs/catalog/*.jpg, 960x600, under 100 KB) from the hosted Sample-mode example.
// Serve docs/ at /snow-packs/packs/institutional-client-reporting/ first, e.g. from a folder with a symlink:
//   ln -s "$PWD/docs" /tmp/serve/snow-packs/packs/institutional-client-reporting && python3 -m http.server 8741 -d /tmp/serve
// Needs Python with Pillow (set PYTHON to pick one). Then:
//   BASE_URL=http://localhost:8741/snow-packs/packs/institutional-client-reporting/try npm run capture
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:8741/snow-packs/packs/institutional-client-reporting/try';
mkdirSync('docs/images', { recursive: true });
mkdirSync('docs/catalog', { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, colorScheme: 'light' });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
const shot = async (name) => { await page.mouse.move(1430, 890); await page.waitForTimeout(500); await page.screenshot({ path: `docs/images/${name}.png` }); console.log('captured', name); };
const toTop = (loc) => loc.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 24));
const go = async (path) => { await page.goto(`${BASE}${path}`); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1000); };

// 1. Firm view
await go('/');
await page.getByText('Quellmar US Core Equity').first().waitFor();
await shot('01-firm');

// 2. Mandate drill-down: the Technology breach on the growth mandate
await page.getByText('Fenwarren US Growth Equity').first().click();
await page.getByText('Guideline checks at').waitFor();
await shot('02-mandate');
await page.keyboard.press('Escape');

// 3. Report pipeline and exceptions
await toTop(page.getByRole('heading', { name: 'To clear before reports go out' }));
await shot('03-exceptions');

// 4. Client view as the endowment, then its attribution
await go('/client/?c=C02');
await page.getByText('Row access policy applied').waitFor();
await page.waitForTimeout(800);
await shot('04-client');
await toTop(page.getByRole('heading', { name: 'Q3 attribution' }));
await shot('05-attribution');

// 6. A client question answered by the agent as the client role
await page.getByRole('button', { name: 'Which three holdings contributed most to excess return in Q3?' }).click();
await page.getByText('Sample AI response').first().waitFor({ timeout: 20000 });
await toTop(page.getByRole('heading', { name: "Ask about this client's reporting" }));
await shot('06-ask');

// 7. Quarterly letter for the foundation (fee correction disclosed)
await go('/letter/?c=C05');
await page.getByRole('button', { name: 'Draft with AI_COMPLETE' }).click();
await page.getByText('Figure check').waitFor({ timeout: 20000 });
await shot('07-letter');

// 8. Delivery as a share
await go('/deliver/?c=C02');
await page.getByText('What each view returns').waitFor({ timeout: 20000 });
await page.waitForTimeout(600);
await shot('08-deliver');

await browser.close();

// Catalog cards: 960x600 JPG, dashboard first, each under 100 KB.
const cards = ['01-firm', '05-attribution', '02-mandate', '07-letter', '08-deliver', '06-ask'];
execFileSync(process.env.PYTHON ?? 'python3', ['-c', `
import sys, os
from PIL import Image
for i, n in enumerate(sys.argv[1:], 1):
    im = Image.open(f'docs/images/{n}.png').convert('RGB').resize((960, 600), Image.LANCZOS)
    q = 88
    while True:
        p = f'docs/catalog/card-{i}.jpg'
        im.save(p, 'JPEG', quality=q, optimize=True, progressive=True)
        if os.path.getsize(p) < 100_000 or q <= 50: break
        q -= 4
    print(p, os.path.getsize(p))
for n in os.listdir('docs/images'):
    p = f'docs/images/{n}'
    if os.path.getsize(p) > 500_000: Image.open(p).convert('RGB').quantize(256, method=2).save(p, optimize=True)
`, ...cards], { stdio: 'inherit' });
if (errors.length) { console.error('Console errors:', errors); process.exitCode = 1; }
