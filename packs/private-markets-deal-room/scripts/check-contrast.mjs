// Checks WCAG AA contrast (4.5:1) for text tokens on their backgrounds, in both color schemes.
//   node scripts/check-contrast.mjs
import { readFileSync } from 'node:fs';
const css = readFileSync('app/globals.css', 'utf8');
const block = (sel) => Object.fromEntries([...css.slice(css.indexOf(sel)).split('}')[0].matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const PAIRS = [['ink', 'paper'], ['ink-2', 'surface'], ['ink-3', 'paper'], ['ink-3', 'surface'], ['ink-3', 'surface-2'], ['brass', 'paper'], ['brass', 'brass-soft'],
  ['breach', 'breach-soft'], ['breach', 'surface'], ['watch', 'watch-soft'], ['ok', 'ok-soft'], ['ink-2', 'surface-2'], ['bar-ink', 'bar'], ['bar-dim', 'bar']];
let fail = 0;
for (const [name, sel] of [['light', ':root'], ['dark', '.dark {']]) {
  const t = block(sel);
  for (const [fg, bg] of PAIRS) { const r = ratio(t[fg], t[bg]); if (r < 4.5) fail++; console.log(`${name.padEnd(5)} ${fg.padEnd(8)} on ${bg.padEnd(11)} ${r.toFixed(2)}${r < 4.5 ? '  FAIL' : ''}`); }
}
process.exit(fail ? 1 : 0);
