// The quarterly letter: the fact pack it is drafted from, the AI_COMPLETE prompt, and a check that
// every figure in the draft appears in the fact pack. Shared by Live and Sample mode.
import type { ClientReport, Fact, Firm } from './icr-data';

export const pct = (x: number) => `${x >= 0 ? '+' : '-'}${Math.abs(x * 100).toFixed(2)}%`;
export const pp = (x: number) => `${x >= 0 ? '+' : '-'}${Math.abs(x * 100).toFixed(2)} percentage points`;
export const musd = (x: number) => `$${(x / 1e6).toFixed(1)} million`;
export const usd2 = (x: number) => `$${x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function buildFacts(firm: Firm, r: Pick<ClientReport, 'clientName' | 'mandates'>): Fact[] {
  const f: Fact[] = [{ label: 'Client', value: r.clientName }, { label: 'Reporting period', value: `${firm.quarter} (1 July to 30 September 2026)` }];
  for (const m of r.mandates) {
    const per = (k: string) => m.periods.find((p) => p.period === k)!;
    const q = per('QTD'), y = per('YTD');
    const top = [...m.contributions].sort((a, b) => b.active - a.active)[0];
    const worst = [...m.contributions].sort((a, b) => a.active - b.active)[0];
    const sec = [...m.sectors].sort((a, b) => Math.abs(b.allocation + b.selection) - Math.abs(a.allocation + a.selection))[0];
    const P = m.mandateName;
    f.push(
      { label: `${P}: benchmark`, value: m.benchmark },
      { label: `${P}: market value at 30 September 2026`, value: musd(m.mvUsd) },
      { label: `${P}: Q3 return`, value: pct(q.port) },
      { label: `${P}: Q3 benchmark return`, value: pct(q.bench) },
      { label: `${P}: Q3 excess return`, value: pp(q.port - q.bench) },
      { label: `${P}: year-to-date return`, value: pct(y.port) },
      { label: `${P}: year-to-date benchmark return`, value: pct(y.bench) },
    );
    if (top) f.push({ label: `${P}: largest positive contributor to Q3 excess return`, value: `${top.securityName} (${top.sector}), ${pp(top.active)}; Q3 price return ${pct(top.ret)}` });
    if (worst && worst.active < 0) f.push({ label: `${P}: largest detractor from Q3 excess return`, value: `${worst.securityName} (${worst.sector}), ${pp(worst.active)}` });
    if (sec) f.push({ label: `${P}: sector with the largest attribution effect`, value: `${sec.sector}: allocation ${pp(sec.allocation)}, selection ${pp(sec.selection)}` });
    for (const l of firm.limits.filter((l) => l.mandateId === m.mandateId && l.isBreach)) {
      f.push({ label: `${P}: guideline breach at 30 September 2026`, value: `${l.subject} weight ${l.actualPct.toFixed(2)}% against a ${l.maxPct.toFixed(2)}% limit` });
    }
    for (const fl of m.flows.filter((x) => x.date >= '2026-07-01')) f.push({ label: `${P}: cash flow on ${fl.date}`, value: `${fl.type}, ${musd(Math.abs(fl.amountUsd))}` });
    const fee = firm.fees.find((x) => x.mandateId === m.mandateId && x.quarter === firm.quarter);
    if (fee) {
      f.push({ label: `${P}: Q3 management fee per the fee schedule`, value: usd2(fee.expectedUsd) });
      if (fee.isException) f.push({ label: `${P}: fee correction`, value: `the Q3 invoice was issued at ${usd2(fee.billedUsd)}; a corrected invoice of ${usd2(fee.expectedUsd)} will follow` });
    }
  }
  return f;
}

export function letterPrompt(firmName: string, clientName: string, quarter: string, facts: Fact[]): string {
  return `You are drafting the ${quarter} quarterly letter from ${firmName} to its institutional client ${clientName}.
All names are fictional and all data is synthetic.

FACT PACK (the only source you may use):
${facts.map((x) => `- ${x.label}: ${x.value}`).join('\n')}

Rules:
- Use only figures from the fact pack, copied character for character (for example "+1.27 percentage points", "$232.5 million"). Do not compute, round or invent any other number.
- Disclose every guideline breach and every fee correction in the fact pack plainly, in their own paragraph.
- If the fact pack lists no guideline breach for a mandate, say only that it was within its guidelines at 30 September 2026; make no claim about other dates.
- No forecasts, no market predictions, no investment advice. Do not name any real company, index, person or regulator.
- Plain text, no markdown, about 250 to 320 words. Open with "Dear ${clientName} team," and sign off as "Client Service, ${firmName}".
- Paragraphs: performance, what drove results, positioning and guidelines, fees and cash flows, closing.`;
}

const FIG = /[+\-−]?\$?\d[\d,]*(?:\.\d+)?(?:\s?(?:%|percentage points|million))?/g;
const norm = (x: string) => x.replace(/−/g, '-').replace(/\s+/g, ' ').trim();

/** Every percentage, dollar amount and percentage-point figure in the letter, and whether it is in the fact pack. */
export function checkFigures(text: string, facts: Fact[]): { figure: string; ok: boolean }[] {
  const pack = facts.map((f) => norm(f.value)).join(' | ');
  const seen = new Set<string>();
  const out: { figure: string; ok: boolean }[] = [];
  for (const m of text.match(FIG) ?? []) {
    const fig = norm(m);
    if (!/[%$]|percentage points|million/.test(fig) || seen.has(fig)) continue;
    seen.add(fig);
    const bare = fig.replace(/^\+/, '');
    out.push({ figure: fig, ok: pack.includes(fig) || pack.includes(bare) || pack.includes('+' + bare) });
  }
  return out;
}
