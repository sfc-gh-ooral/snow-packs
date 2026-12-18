// Captures the landing-page screenshots (docs/images/*.png, 1440x900) and the catalog card
// previews (docs/catalog/*.jpg, 960x600, under 100 KB) from the hosted Sample-mode example.
// Serve docs/ at /snow-packs/packs/data-product-publisher/ first, e.g. from a folder holding a symlink:
//   ln -s "$PWD/docs" /tmp/serve/snow-packs/packs/data-product-publisher && python3 -m http.server 8731 -d /tmp/serve
// Needs Python with Pillow (set PYTHON to pick one). Then: BASE_URL=http://localhost:8731/snow-packs/packs/data-product-publisher/try npm run capture
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:8731/snow-packs/packs/data-product-publisher/try';
mkdirSync('docs/images', { recursive: true });
mkdirSync('docs/catalog', { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, colorScheme: 'light' });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const shot = async (name) => { await page.mouse.move(1430, 890); await page.waitForTimeout(400); await page.screenshot({ path: `docs/images/${name}.png` }); console.log('captured', name); };
const toTop = (loc) => loc.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 110));
const go = async (path) => { await page.goto(`${BASE}${path}`); await page.waitForLoadState('networkidle'); await page.waitForTimeout(900); };

// 1. Catalog
await go('/');
await shot('01-catalog');

// 2. Package: Basic tier, masking preview on ESG scores, saved listing draft
await go('/package/');
await page.getByText('Masking preview by tier').waitFor();
await page.waitForTimeout(2600);
await shot('02-package');

// 3. Masking preview scrolled into view
await toTop(page.getByRole('heading', { name: 'Masking preview by tier' }));
await shot('03-masking');

// 4-5. Consumer preview: the carbon intensity question as Basic, then as Premium
await go('/preview/');
await page.getByRole('button', { name: /carbon intensity/ }).click();
await page.getByText('Sample AI response').waitFor({ timeout: 20000 });
await shot('04-preview-basic');
await page.getByRole('button', { name: 'Premium', exact: true }).last().click();
await page.getByText('Dolmera Energy (DOLM)').first().waitFor({ timeout: 20000 });
await shot('05-preview-premium');

// 6. Usage and revenue
await go('/usage/');
await shot('06-usage');

// 7. Drill-down: the churn-risk subscriber
await page.getByRole('button', { name: /Torvane Partners/ }).first().click();
await page.getByText('Weekly reads since June').waitFor();
await page.waitForTimeout(600);
await shot('07-usage-drawer');
await page.keyboard.press('Escape');

// 8. Usage further down: subscribers table and column reads
await toTop(page.getByRole('heading', { name: 'Weekly reads by dataset' }));
await shot('08-usage-subscribers');

await browser.close();

// Catalog cards: 960x600 JPG, dashboard first, each under 100 KB.
const cards = ['01-catalog', '05-preview-premium', '03-masking', '06-usage', '07-usage-drawer', '04-preview-basic'];
execFileSync(process.env.PYTHON ?? 'python3', ['-c', `
import sys
from PIL import Image
import os
for i, n in enumerate(sys.argv[1:], 1):
    im = Image.open(f'docs/images/{n}.png').convert('RGB').resize((960, 600), Image.LANCZOS)
    q = 86
    while True:
        p = f'docs/catalog/card-{i}.jpg'
        im.save(p, 'JPEG', quality=q, optimize=True, progressive=True)
        if os.path.getsize(p) < 100_000 or q <= 50: break
        q -= 4
    print(p, os.path.getsize(p))
`, ...cards], { stdio: 'inherit' });
if (errors.length) { console.error('Console errors:', errors); process.exitCode = 1; }
