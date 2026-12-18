// Builds the variance fact pack the commentary is drafted from, and checks the draft's figures
// against it. Pure functions, used by both Live mode (server) and Sample mode (browser).
import { type Consolidated, type FactLine, period, type PeriodKey, REPORT_LINES, type Variance } from '@/lib/types';

export function fmtM(v: number, signed = false): string {
  const m = Math.abs(v) / 1e6;
  const s = `$${m.toFixed(1)}M`;
  if (!signed) return v < 0 ? `-${s}` : s;
  return `${v < 0 ? '-' : '+'}${s}`;
}
const fav = (v: number) => (v >= 0 ? 'favorable' : 'unfavorable');
const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0);

export function buildFacts(p: PeriodKey, c: Consolidated, v: Variance): FactLine[] {
  const out: FactLine[] = [];
  const label = period(p).label;
  const ptA = sum(c.pl, (x) => x.ACTUAL), ptB = sum(c.pl, (x) => x.BUDGET);
  out.push({ key: 'pretax', text: `Period: ${label}. Consolidated pre-tax income ${fmtM(ptA)} against budget ${fmtM(ptB)}, variance ${fmtM(ptA - ptB, true)} (${fav(ptA - ptB)}).` });
  for (const line of REPORT_LINES) {
    const xs = c.pl.filter((x) => x.REPORT_LINE === line);
    const a = sum(xs, (x) => x.ACTUAL), b = sum(xs, (x) => x.BUDGET), cc = sum(xs, (x) => x.ACTUAL_CC);
    out.push({ key: line, text: `${line}: actual ${fmtM(Math.abs(a))}, budget ${fmtM(Math.abs(b))}, variance ${fmtM(a - b, true)} (${fav(a - b)}); at budget FX rates the variance is ${fmtM(cc - b, true)}.` });
  }
  const lines = v.rows.filter((r) => r.ENTITY_ID !== 'ELIM');
  const worst = [...lines].sort((a, b) => a.VAR - b.VAR).slice(0, 4).filter((r) => r.VAR < 0);
  const best = [...lines].sort((a, b) => b.VAR - a.VAR).slice(0, 3).filter((r) => r.VAR > 0);
  const desc = (r: (typeof lines)[number]) => `${r.ENTITY_NAME}, ${r.COST_CENTER_NAME}${r.VENDOR ? ` (vendor: ${r.VENDOR})` : ''}, ${r.ACCOUNT_NAME}: actual ${fmtM(r.ACTUAL)}, budget ${fmtM(r.BUDGET)}, variance ${fmtM(r.VAR, true)}`;
  worst.forEach((r, i) => out.push({ key: `worst${i}`, text: `Largest unfavorable line ${i + 1}: ${desc(r)}.` }));
  best.forEach((r, i) => out.push({ key: `best${i}`, text: `Largest favorable line ${i + 1}: ${desc(r)}.` }));
  const ents = [...new Set(v.nii.map((n) => n.ENTITY_ID))];
  for (const e of ents) {
    const xs = v.nii.filter((n) => n.ENTITY_ID === e);
    const vol = sum(xs, (n) => n.VOLUME), rate = sum(xs, (n) => n.RATE);
    if (Math.abs(vol) + Math.abs(rate) < 1e6) continue;
    out.push({ key: `nii-${e}`, text: `${xs[0].ENTITY_NAME} net interest income variance at budget FX: volume effect ${fmtM(vol, true)}, rate effect ${fmtM(rate, true)}, total ${fmtM(vol + rate, true)}.` });
  }
  for (const e of c.entities) {
    const xs = v.rows.filter((r) => r.ENTITY_ID === e.ENTITY_ID && r.REPORT_LINE !== 'Non-interest expense' && r.REPORT_LINE !== 'Provision for credit losses');
    const fx = sum(xs, (r) => r.FX);
    if (Math.abs(fx) < 1e6) continue;
    out.push({ key: `fx-${e.ENTITY_ID}`, text: `${e.ENTITY_NAME} (${e.CURRENCY}) revenue variance as reported ${fmtM(sum(xs, (r) => r.VAR), true)}, at budget FX rates ${fmtM(sum(xs, (r) => r.VAR_CC), true)}; FX translation effect ${fmtM(fx, true)}.` });
  }
  for (const ic of c.ic.filter((x) => x.STATUS !== 'Matched')) {
    out.push({ key: `ic-${ic.DOCUMENT_ID}`, text: `Unreconciled intercompany billing ${ic.DOCUMENT_ID} (${ic.MONTH.slice(0, 7)}): ${ic.SELLER_NAME} billed ${fmtM(ic.SELLER_AMOUNT)}, ${ic.BUYER_NAME} booked ${fmtM(ic.BUYER_AMOUNT)}; ${fmtM(ic.DIFFERENCE)} of intercompany revenue is not eliminated and remains in consolidated revenue.${ic.NOTE ? ` Note: ${ic.NOTE}.` : ''}` });
  }
  return out;
}

export function commentaryPrompt(p: PeriodKey, facts: FactLine[]): string {
  return [
    `You are the head of financial planning and analysis at Marrowind Financial Group, a fictional banking group.`,
    `Write the variance commentary for ${period(p).label} for the CFO's monthly pack.`,
    `Rules: use only the facts below. Copy every dollar figure exactly as written in the facts (for example $8.9M); do not compute new figures, percentages or totals.`,
    `Structure: a two-sentence headline paragraph, then sections titled "Revenue", "Expenses", "Net interest income", "FX" and "Consolidation and intercompany" (skip a section if no fact covers it), each 1 to 3 sentences.`,
    `Explain what drove each variance. Call out when a reported result hides an underlying miss. Do not give accounting or investment advice. Do not name any real company. Plain text with section titles on their own line, no markdown symbols.`,
    `Facts:`,
    ...facts.map((f) => `- ${f.text}`),
  ].join('\n');
}

/** Every $ figure in the draft must appear verbatim (ignoring sign) somewhere in the fact pack. */
export function checkFigures(draft: string, facts: FactLine[]): { figure: string; ok: boolean }[] {
  const pack = facts.map((f) => f.text).join(' ').replace(/[+-]\$/g, '$');
  const seen = new Set<string>();
  const out: { figure: string; ok: boolean }[] = [];
  for (const m of draft.matchAll(/\$\d[\d,]*(?:\.\d+)?\s?(?:M|B|K|million|billion)?/g)) {
    const f = m[0].replace(/\s?million$/, 'M').replace(/\s?billion$/, 'B').replace(/\s/g, '');
    if (seen.has(f)) continue;
    seen.add(f);
    out.push({ figure: f, ok: pack.includes(f) });
  }
  return out;
}
