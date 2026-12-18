// Deterministic synthetic data for Private Markets Deal Room.
// Writes gzipped CSVs to data/csv/, one PDF per document to data/docs/, and an SVG copy of each page
// to public/docs/ so the app can draw AI_EXTRACT citation boxes on it.
// Same seed, same output. Every company, fund, investor and number here is invented.
//   node scripts/generate-data.mjs
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

let seed = 20261130;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const between = (lo, hi) => lo + rnd() * (hi - lo);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const r1 = (x) => Math.round(x * 10) / 10;
const r3 = (x) => Math.round(x * 1000) / 1000;

export const AS_OF = '2026-11-30';
const QUARTERS = ['2024Q4', '2025Q1', '2025Q2', '2025Q3', '2025Q4', '2026Q1', '2026Q2', '2026Q3'];
const qEnd = (q) => { const y = +q.slice(0, 4), n = +q.slice(5); return `${y}-${['03-31', '06-30', '09-30', '12-31'][n - 1]}`; };
const qLabel = (q) => `Q${q.slice(5)} ${q.slice(0, 4)}`;
const qIndex = (q) => +q.slice(0, 4) * 4 + (+q.slice(5) - 1);
const qOf = (date) => { const [y, m] = date.split('-').map(Number); return `${y}Q${Math.ceil(m / 3)}`; };
const allQuarters = (from, to) => { const out = []; for (let i = qIndex(from); i <= qIndex(to); i++) out.push(`${Math.floor(i / 4)}Q${(i % 4) + 1}`); return out; };
// Report quarters: the two most recent quarters arrive only as PDFs.
const PDF_QUARTERS = ['2026Q2', '2026Q3'];

// ---------------------------------------------------------------------------
// Funds and investors
// ---------------------------------------------------------------------------
const FUNDS = [
  { fund_id: 'F2', fund_name: 'Growth Buyout Fund II', vintage: 2017, commitment_musd: 450, strategy: 'Lower mid-market buyout', status: 'Harvesting', sector_limit_pct: 35 },
  { fund_id: 'F3', fund_name: 'Growth Buyout Fund III', vintage: 2020, commitment_musd: 700, strategy: 'Lower mid-market buyout', status: 'Fully invested', sector_limit_pct: 35 },
  { fund_id: 'F4', fund_name: 'Growth Buyout Fund IV', vintage: 2024, commitment_musd: 1100, strategy: 'Mid-market buyout', status: 'Investing', sector_limit_pct: 35 },
];
// Coined name stems so no investor matches a real institution.
const LPS = [
  ['LP01', 'Kelvara County Employees Retirement System', 'Public pension'], ['LP02', 'Drumholt State Teachers Fund', 'Public pension'],
  ['LP03', 'Ostravel University Endowment', 'Endowment'], ['LP04', 'Fenmoor Family Office', 'Family office'],
  ['LP05', 'Calvadine Mutual Life', 'Insurance'], ['LP06', 'Brisworth Foundation', 'Foundation'],
  ['LP07', 'Tarnley Municipal Pension Plan', 'Public pension'], ['LP08', 'Quellan Sovereign Reserve', 'Sovereign wealth'],
  ['LP09', 'Harvel Private Wealth Pool', 'Wealth platform'], ['LP10', 'Ondrecht Health System Pension', 'Corporate pension'],
  ['LP11', 'Merriwick College Endowment', 'Endowment'], ['LP12', 'Sallowfield Fund of Funds', 'Fund of funds'],
];

// ---------------------------------------------------------------------------
// Holdings (one closed deal each). Costs in USD millions.
// ---------------------------------------------------------------------------
const C = (o) => o;
const COMPANIES = [
  // Fund II
  C({ id: 'PC01', name: 'Varnley Precision Components', fund: 'F2', sector: 'Industrials', hq: 'Columbus, OH', invested: '2017-08-15', cost: 85, exit: '2022-05-20', moic: 2.4, desc: 'machined components for aerospace and medical device makers' }),
  C({ id: 'PC02', name: 'Quarrow Diagnostic Labs', fund: 'F2', sector: 'Healthcare Services', hq: 'Nashville, TN', invested: '2018-02-12', cost: 70, exit: '2023-11-08', moic: 2.9, desc: 'independent clinical laboratories serving physician groups' }),
  C({ id: 'PC03', name: 'Pemberly Therapy Group', fund: 'F2', sector: 'Healthcare Services', hq: 'Tampa, FL', invested: '2018-09-04', cost: 90, exit: '2024-06-14', moic: 0.32, desc: 'outpatient physical therapy clinics, built by acquisition', writedown: true }),
  C({ id: 'PC04', name: 'Corthan Provisions', fund: 'F2', sector: 'Consumer', hq: 'Denver, CO', invested: '2019-03-18', cost: 75, exit: '2024-12-02', moic: 2.1, desc: 'branded frozen meals sold through grocery chains' }),
  C({ id: 'PC05', name: 'Selwyn Data Systems', fund: 'F2', sector: 'Software', hq: 'Raleigh, NC', invested: '2019-07-22', cost: 80, fv: 2.6, desc: 'scheduling software for field service businesses', ebitda: 26, g: 0.14, margin: 0.34, lev: 3.6, cov: 5.0, icr: 2.5 }),
  // Fund III
  C({ id: 'PC06', name: 'Brenvale Dental Partners', fund: 'F3', sector: 'Healthcare Services', hq: 'Charlotte, NC', invested: '2020-11-09', cost: 110, fv: 1.05, desc: 'general and pediatric dental practices across the Southeast', ebitda: 40, g: 0.11, margin: 0.17, lev: 5.6, cov: 6.25, icr: 1.75, story: 'missed-plan' }),
  C({ id: 'PC07', name: 'Ostrem Packaging Solutions', fund: 'F3', sector: 'Industrials', hq: 'Indianapolis, IN', invested: '2021-02-01', cost: 95, fv: 1.3, desc: 'corrugated and specialty packaging for food producers', ebitda: 38, g: 0.06, margin: 0.15, lev: 4.4, cov: 5.0, icr: 2.0, story: 'covenant' }),
  C({ id: 'PC08', name: 'Elsmere Clinical Staffing', fund: 'F3', sector: 'Healthcare Services', hq: 'Phoenix, AZ', invested: '2021-07-19', cost: 85, fv: 1.4, desc: 'travel and per-diem nurse staffing for hospitals', ebitda: 30, g: 0.09, margin: 0.11, lev: 4.0, cov: 5.25, icr: 2.0, story: 'single-miss' }),
  C({ id: 'PC09', name: 'Gravelin Logistics Software', fund: 'F3', sector: 'Software', hq: 'Atlanta, GA', invested: '2021-11-30', cost: 90, fv: 1.9, desc: 'transport management software for regional carriers', ebitda: 22, g: 0.18, margin: 0.31, lev: 4.5, cov: 6.0, icr: 2.0 }),
  C({ id: 'PC10', name: 'Hestor Home Infusion', fund: 'F3', sector: 'Healthcare Services', hq: 'Birmingham, AL', invested: '2022-05-16', cost: 80, fv: 1.5, desc: 'home infusion pharmacy and nursing services', ebitda: 27, g: 0.12, margin: 0.14, lev: 4.6, cov: 5.75, icr: 2.0 }),
  C({ id: 'PC11', name: 'Juniver Payments', fund: 'F3', sector: 'Fintech', hq: 'Austin, TX', invested: '2022-10-03', cost: 70, fv: 1.2, desc: 'payment processing for property managers', ebitda: 18, g: 0.15, margin: 0.28, lev: 3.8, cov: 5.0, icr: 2.25 }),
  C({ id: 'PC12', name: 'Lanmore Specialty Coatings', fund: 'F3', sector: 'Industrials', hq: 'Chicago, IL', invested: '2023-04-24', cost: 65, fv: 1.15, desc: 'industrial coatings for equipment manufacturers', ebitda: 24, g: 0.07, margin: 0.16, lev: 4.2, cov: 5.5, icr: 2.0 }),
  // Fund IV
  C({ id: 'PC13', name: 'Norvell Behavioral Health', fund: 'F4', sector: 'Healthcare Services', hq: 'Savannah, GA', invested: '2024-04-08', cost: 120, fv: 1.12, desc: 'outpatient behavioral health clinics', ebitda: 34, g: 0.13, margin: 0.16, lev: 5.0, cov: 6.25, icr: 1.75 }),
  C({ id: 'PC14', name: 'Thornbury Field Services', fund: 'F4', sector: 'Business Services', hq: 'Dallas, TX', invested: '2024-08-26', cost: 100, fv: 1.1, desc: 'inspection and maintenance services for commercial HVAC', ebitda: 31, g: 0.09, margin: 0.13, lev: 4.5, cov: 5.75, icr: 2.0 }),
  C({ id: 'PC15', name: 'Ulvara Veterinary Group', fund: 'F4', sector: 'Healthcare Services', hq: 'Denver, CO', invested: '2024-12-09', cost: 110, fv: 1.08, desc: 'general practice and emergency veterinary hospitals', ebitda: 29, g: 0.14, margin: 0.18, lev: 5.2, cov: 6.5, icr: 1.75 }),
  C({ id: 'PC16', name: 'Yarden Policy Software', fund: 'F4', sector: 'Software', hq: 'Columbus, OH', invested: '2025-02-17', cost: 95, fv: 1.06, desc: 'policy administration software for regional insurers', ebitda: 19, g: 0.2, margin: 0.33, lev: 5.0, cov: 6.75, icr: 1.75 }),
  C({ id: 'PC17', name: 'Ashcomb Revenue Cycle', fund: 'F4', sector: 'Healthcare Services', hq: 'Nashville, TN', invested: '2025-08-04', cost: 105, fv: 1.0, desc: 'outsourced billing and collections for physician groups', ebitda: 25, g: 0.12, margin: 0.24, lev: 4.8, cov: 6.0, icr: 2.0 }),
  C({ id: 'PC18', name: 'Zelvane Pet Nutrition', fund: 'F4', sector: 'Consumer', hq: 'Charleston, SC', invested: '2026-01-20', cost: 80, fv: 1.0, desc: 'premium pet food sold online and through pet specialty retail', ebitda: 20, g: 0.1, margin: 0.19, lev: 4.6, cov: 5.75, icr: 2.0 }),
];
const ACTIVE = COMPANIES.filter((c) => !c.exit);

// ---------------------------------------------------------------------------
// Fund cash flows: investments and management fees are called; exits are distributed.
// ---------------------------------------------------------------------------
const capitalCalls = [], distributions = [], navs = [];
const quarterDates = (from, to) => allQuarters(from, to).map(qEnd);
for (const f of FUNDS) {
  let n = 0;
  const feeYears = { F2: [2017, 2026], F3: [2020, 2026], F4: [2024, 2026] }[f.fund_id];
  // Management fee: 1.75% a year on commitments, called each quarter (simplified; no step-down).
  for (const d of quarterDates(`${feeYears[0]}Q2`, '2026Q3')) {
    capitalCalls.push({ call_id: `${f.fund_id}-C${String(++n).padStart(3, '0')}`, fund_id: f.fund_id, call_date: d, amount_musd: r3(f.commitment_musd * 0.0175 / 4), purpose: 'Management fee' });
  }
  for (const c of COMPANIES.filter((x) => x.fund === f.fund_id)) {
    capitalCalls.push({ call_id: `${f.fund_id}-C${String(++n).padStart(3, '0')}`, fund_id: f.fund_id, call_date: c.invested, amount_musd: c.cost, purpose: `Investment: ${c.name}` });
  }
  let m = 0;
  for (const c of COMPANIES.filter((x) => x.fund === f.fund_id && x.exit)) {
    distributions.push({ distribution_id: `${f.fund_id}-D${String(++m).padStart(3, '0')}`, fund_id: f.fund_id, distribution_date: c.exit, amount_musd: r3(c.cost * c.moic), source: `Exit: ${c.name}` });
  }
  // Quarterly NAV: unrealized holdings at fair value. Value moves linearly from cost to today's mark.
  for (const q of allQuarters(`${f.vintage}Q3`, '2026Q3')) {
    const end = qEnd(q);
    let nav = 0;
    for (const c of COMPANIES.filter((x) => x.fund === f.fund_id && x.invested <= end && (!x.exit || x.exit > end))) {
      const mark = c.exit ? (c.writedown ? 1 - 0.68 * Math.min(1, Math.max(0, (qIndex(q) - qIndex('2021Q4')) / 8)) : 1 + (c.moic - 1) * 0.6 * Math.min(1, (qIndex(q) - qIndex(qOf(c.invested))) / 16)) : c.fv;
      const t = c.exit ? 1 : Math.min(1, (qIndex(q) - qIndex(qOf(c.invested))) / Math.max(1, qIndex('2026Q3') - qIndex(qOf(c.invested))));
      nav += c.cost * (c.exit ? mark : 1 + (mark - 1) * t);
    }
    navs.push({ fund_id: f.fund_id, quarter_end: end, nav_musd: r3(nav) });
  }
}
const lpCommitments = [];
for (const f of FUNDS) {
  const members = LPS.filter((_, i) => (i + f.vintage) % 5 !== 0);
  const w = members.map(() => between(0.5, 2)); const tot = w.reduce((a, b) => a + b, 0);
  let left = f.commitment_musd;
  members.forEach(([lp_id, name, type], i) => {
    const amt = i === members.length - 1 ? r1(left) : r1(f.commitment_musd * w[i] / tot); left -= amt;
    lpCommitments.push({ fund_id: f.fund_id, lp_id, lp_name: name, lp_type: type, commitment_musd: amt });
  });
}

// ---------------------------------------------------------------------------
// Quarterly KPIs: plan (board-approved budget) and actuals. Actuals through Q1 2026 come from the
// portfolio system; Q2 and Q3 2026 arrive only in company reports (PDFs).
// ---------------------------------------------------------------------------
const kpis = [], reports = [];
for (const c of ACTIVE) {
  const first = QUARTERS.find((q) => qEnd(q) >= c.invested) ?? '2026Q1';
  const qs = QUARTERS.slice(QUARTERS.indexOf(first));
  const base = c.ebitda / 4; let prevActual = [];
  let netDebt = c.ebitda * c.lev;
  qs.forEach((q, i) => {
    const planE = base * (1 + c.g) ** (i / 4);
    let dev = between(-0.035, 0.045);
    if (c.story === 'missed-plan' && q === '2026Q2') dev = -0.142;
    if (c.story === 'missed-plan' && q === '2026Q3') dev = -0.187;
    if (c.story === 'single-miss' && q === '2026Q3') dev = -0.094;
    const actualE = planE * (1 + dev);
    const planR = planE / c.margin, actualR = actualE / (c.margin * (1 + dev * 0.35));
    prevActual.push(actualE);
    const ltm = prevActual.slice(-4).reduce((a, b) => a + b, 0) * (4 / Math.min(4, prevActual.length));
    if (c.story === 'covenant' && q === '2026Q2') netDebt += 58; // debt-funded add-on acquisition
    else netDebt -= between(0.3, 1.1);
    const inPdf = PDF_QUARTERS.includes(q);
    kpis.push({ company_id: c.id, fiscal_quarter: q, quarter_end: qEnd(q), plan_revenue_musd: r1(planR), plan_ebitda_musd: r1(planE),
      actual_revenue_musd: inPdf ? '' : r1(actualR), actual_ebitda_musd: inPdf ? '' : r1(actualE), source_system: inPdf ? '' : 'Portfolio monitoring system' });
    if (inPdf) {
      const interest = netDebt * between(0.088, 0.096);
      reports.push({ company: c, q, revenue: r1(actualR), ebitda: r1(actualE), ltm: r1(ltm), netDebt: r1(netDebt), cash: r1(between(6, 22)), interest: r1(interest), headcount: Math.round(actualR * between(7, 11)), prior: r1(actualR / (1 + c.g * between(0.6, 1.2))) });
    }
  });
}

// ---------------------------------------------------------------------------
// Deal pipeline. Closed deals map to the holdings above; open deals are the current pipeline.
// ---------------------------------------------------------------------------
const deals = COMPANIES.map((c, i) => ({ deal_id: `D-${101 + i}`, project_name: `Project ${['Anvil', 'Quill', 'Marlow', 'Hearth', 'Signal', 'Molar', 'Carton', 'Shift', 'Route', 'Drip', 'Ledger', 'Gloss', 'Compass', 'Kennel', 'Vent', 'Charter', 'Remit', 'Kibble'][i]}`,
  target_name: c.name, sector: c.sector, stage: 'Closed', fund_id: c.fund, ev_musd: Math.round(c.cost * between(2.1, 2.6)), entry_multiple: r1(between(9, 13.5)),
  entered_date: new Date(Date.parse(c.invested) - 150 * 864e5).toISOString().slice(0, 10), status_date: c.invested, company_id: c.id,
  outcome: c.exit ? (c.writedown ? `Written down, exited at ${c.moic.toFixed(2)}x` : `Realized ${c.moic.toFixed(1)}x`) : 'Held' }));
// Coined target names; the pipeline story deal is Project Wren.
const PIPE = [
  ['Wren', 'Fenwick Physio Partners', 'Healthcare Services', 'IC review', 410, 11.8, 'outpatient physical therapy clinics, growing by acquisition'],
  ['Basalt', 'Dravenport Industrial Pumps', 'Industrials', 'Diligence', 260, 9.6, 'aftermarket pumps and parts for water utilities'],
  ['Lumen', 'Oriel Benefits Software', 'Software', 'Diligence', 320, 14.2, 'benefits administration software for mid-size employers'],
  ['Tern', 'Castelmar Home Health', 'Healthcare Services', 'Screening', 190, 10.4, 'skilled home health agencies'],
  ['Ferrous', 'Brockhaven Metal Services', 'Industrials', 'IC review', 280, 8.7, 'metal service centers cutting and finishing steel'],
  ['Saffron', 'Velmont Specialty Foods', 'Consumer', 'Diligence', 210, 10.9, 'ethnic sauces and condiments for grocery and food service'],
  ['Quay', 'Harlowe Marine Logistics', 'Business Services', 'Sourced', 150, 9.1, 'port drayage and container yard services'],
  ['Ember', 'Tamsin Fire Protection', 'Business Services', 'Screening', 175, 11.2, 'fire alarm inspection and sprinkler services'],
  ['Cobalt', 'Arvelle Lending Platform', 'Fintech', 'Sourced', 240, 12.5, 'loan origination software for credit unions'],
  ['Thistle', 'Glenmorrow Senior Living Services', 'Healthcare Services', 'Sourced', 220, 10.1, 'management services for senior living operators'],
  ['Atlas', 'Pellmere Survey Group', 'Business Services', 'Screening', 130, 8.9, 'land and utility surveying'],
  ['Juno', 'Cressida Dermatology Partners', 'Healthcare Services', 'Screening', 260, 12.9, 'dermatology practices with in-house pathology'],
  ['Spindle', 'Rothwell Textile Recycling', 'Industrials', 'Sourced', 95, 7.8, 'post-industrial textile recycling'],
  ['Halo', 'Inverly School Software', 'Software', 'Signed', 290, 15.1, 'student information software for private schools'],
  ['Pike', 'Sorrento Outdoor Brands', 'Consumer', 'Sourced', 160, 9.7, 'camping and outdoor cooking equipment'],
  ['Orbit', 'Kestwick Data Centers Services', 'Business Services', 'Sourced', 340, 13.4, 'critical facilities maintenance for data centers'],
];
PIPE.forEach(([p, t, s, st, ev, mult, desc], i) => deals.push({ deal_id: `D-${201 + i}`, project_name: `Project ${p}`, target_name: t, sector: s, stage: st, fund_id: 'F4',
  ev_musd: ev, entry_multiple: mult, entered_date: new Date(Date.parse('2026-11-30') - (40 + i * 13) * 864e5).toISOString().slice(0, 10),
  status_date: new Date(Date.parse('2026-11-30') - (3 + i * 4) * 864e5).toISOString().slice(0, 10), company_id: '', outcome: 'Open', _desc: desc }));

// ---------------------------------------------------------------------------
// Minimal PDF writer (text, lines, boxes; Helvetica), no dependencies, plus an SVG copy of each page.
// ---------------------------------------------------------------------------
function pdf(pages) {
  const esc = (s) => String(s).replace(/[\\()]/g, (m) => `\\${m}`).replace(/[^\x20-\x7e]/g, '-');
  const objs = []; const add = (s) => { objs.push(s); return objs.length; };
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const bold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  const pagesId = objs.length + 1; objs.push(null);
  const kids = [];
  for (const ops of pages) {
    const body = ops.map((o) => o.t !== undefined
      ? `BT /${o.b ? 'F2' : 'F1'} ${o.s ?? 9} Tf ${o.x} ${o.y} Td (${esc(o.t)}) Tj ET`
      : o.rect ? `${o.rect.join(' ')} re S` : `${o.line.slice(0, 2).join(' ')} m ${o.line.slice(2).join(' ')} l S`).join('\n');
    const content = add(`<< /Length ${Buffer.byteLength(body)} >>\nstream\n${body}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${font} 0 R /F2 ${bold} 0 R >> >> /Contents ${content} 0 R >>`));
  }
  objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  const catalog = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((x) => `${String(x).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
function svg(ops) {
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const body = ops.map((o) => o.t !== undefined
    ? `<text x="${o.x}" y="${792 - o.y}" font-size="${o.s ?? 9}"${o.b ? ' font-weight="bold"' : ''}>${esc(o.t)}</text>`
    : o.rect ? `<rect x="${o.rect[0]}" y="${792 - o.rect[1] - o.rect[3]}" width="${o.rect[2]}" height="${o.rect[3]}" fill="none" stroke="#333" stroke-width="0.8"/>`
      : `<line x1="${o.line[0]}" y1="${792 - o.line[1]}" x2="${o.line[2]}" y2="${792 - o.line[3]}" stroke="#333" stroke-width="0.8"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 612 792" font-family="Helvetica, Arial, sans-serif" fill="#111"><rect width="612" height="792" fill="#fff"/>${body}</svg>`;
}
const m = (x) => `$${x.toFixed(1)}M`;
function wrap(text, n) { const w = text.split(' '); const lines = []; let l = ''; for (const x of w) { if ((l + ' ' + x).trim().length > n) { lines.push(l.trim()); l = x; } else l += ' ' + x; } if (l.trim()) lines.push(l.trim()); return lines; }
function para(ops, text, y, n = 104, s = 9) { for (const l of wrap(text, n)) { ops.push({ t: l, x: 44, y, s }); y -= s + 3; } return y; }
const FOOT = 'Synthetic document generated for a software example. All companies, people and figures are invented.';
const docs = [], files = {};
function emit(name, ops, meta) { files[name] = { pdf: pdf([ops]), svg: svg(ops) }; docs.push({ file_name: `${name}.pdf`, ...meta }); }

// Quarterly company report
const COMMENTARY = {
  'missed-plan': {
    '2026Q2': 'Same-practice patient visits were below budget as two Medicaid managed care plans in our largest state cut pediatric reimbursement rates in April. Associate dentist turnover reached 31% annualized, and four practices operated without a full-time dentist for part of the quarter. Adjusted EBITDA was below budget.',
    '2026Q3': 'Reimbursement pressure continued and associate dentist turnover remained elevated. Three de novo practices opened later than planned. Adjusted EBITDA was below budget for the second consecutive quarter. Management has started a recruiting program and a review of payer contracts.',
  },
  covenant: { '2026Q2': 'We closed the acquisition of a regional folding-carton plant in May, funded with an incremental term loan. Integration is on schedule. Volumes from food producer customers were in line with budget.', '2026Q3': 'Integration of the acquired plant continues; synergies are expected from 2027. Resin and liner board costs were stable. Leverage rose after the add-on financing and will decline as synergies are delivered.' },
  'single-miss': { '2026Q3': 'Travel nurse bill rates declined faster than budget as hospital clients reduced contract labor. Per-diem volumes held up. Adjusted EBITDA was below budget this quarter.' },
};
for (const r of reports) {
  const c = r.company; const name = `QR_${c.id}_${r.q}`;
  const ops = [];
  ops.push({ t: `${c.name.toUpperCase()}`, x: 40, y: 750, s: 14, b: true }, { t: `Quarterly report to shareholders - quarter ended ${qEnd(r.q)} (${qLabel(r.q)})`, x: 40, y: 732, s: 10 });
  ops.push({ t: `Headquarters: ${c.hq}    Sector: ${c.sector}    Unaudited, USD millions unless stated`, x: 40, y: 716, s: 8 }, { line: [40, 708, 572, 708] });
  ops.push({ t: 'FINANCIAL SUMMARY', x: 40, y: 688, s: 9, b: true });
  const rows = [
    ['Revenue (quarter)', m(r.revenue), `Prior-year quarter: ${m(r.prior)}`],
    ['Adjusted EBITDA (quarter)', m(r.ebitda), `Margin: ${(100 * r.ebitda / r.revenue).toFixed(1)}%`],
    ['LTM adjusted EBITDA', m(r.ltm), 'Last twelve months'],
    ['Net debt (period end)', m(r.netDebt), 'Term loan and revolver, less cash'],
    ['Cash and equivalents', m(r.cash), ''],
    ['LTM cash interest expense', m(r.interest), ''],
    ['Headcount (period end)', String(r.headcount), 'Full-time equivalents'],
  ];
  let y = 668;
  for (const [a, b, cmt] of rows) { ops.push({ t: a, x: 48, y, s: 9 }, { t: b, x: 300, y, s: 9, b: true }, { t: cmt, x: 400, y, s: 8 }); y -= 6; ops.push({ line: [44, y, 568, y] }); y -= 14; }
  y -= 10;
  ops.push({ t: 'MANAGEMENT COMMENTARY', x: 40, y, s: 9, b: true }); y -= 16;
  const text = COMMENTARY[c.story]?.[r.q] ?? `Trading was in line with expectations. The company continued to grow its base of ${c.desc} customers and invested in sales capacity. Working capital and cash conversion were in line with the prior quarter.`;
  y = para(ops, text, y);
  ops.push({ t: FOOT, x: 40, y: 50, s: 7 });
  emit(name, ops, { doc_type: 'Quarterly report', company_id: c.id, deal_id: '', fund_id: c.fund, fiscal_quarter: r.q, doc_date: qEnd(r.q) === '2026-09-30' ? '2026-11-06' : '2026-08-07', title: `${c.name} ${qLabel(r.q)} quarterly report` });
}

// Credit facility term sheet (one per active holding)
for (const c of ACTIVE) {
  const name = `TS_${c.id}`; const ops = [];
  const tl = Math.round(c.ebitda * c.lev / 5) * 5, rcf = Math.round(tl * 0.12 / 5) * 5 || 10;
  ops.push({ t: 'SENIOR SECURED CREDIT FACILITIES', x: 40, y: 750, s: 14, b: true }, { t: 'Summary of principal terms and conditions (indicative, for discussion)', x: 40, y: 732, s: 10 }, { line: [40, 722, 572, 722] });
  const terms = [
    ['Borrower', `${c.name} (and subsidiaries)`], ['Sponsor', `${FUNDS.find((f) => f.fund_id === c.fund).fund_name}`], ['Lenders', 'A club of direct lenders'],
    ['Term loan', `$${tl}M first lien term loan`], ['Revolving facility', `$${rcf}M revolving credit facility`],
    ['Maturity', `${2029 + (+c.invested.slice(0, 4) % 3)}-${c.invested.slice(5, 7)}-${c.invested.slice(8, 10)} (term loan, after the 2026 refinancing)`], ['Pricing', `Term SOFR + ${pick([500, 525, 550, 575])} bps, 0.75% floor`],
    ['Maximum Total Net Leverage Ratio', `${c.cov.toFixed(2)}x, tested quarterly on LTM adjusted EBITDA`],
    ['Minimum Interest Coverage Ratio', `${c.icr.toFixed(2)}x, tested quarterly (LTM adjusted EBITDA / LTM cash interest)`],
    ['Equity cure', 'Up to two cures in any four consecutive quarters'], ['Reporting', 'Quarterly financial statements within 45 days of quarter end'],
  ];
  let y = 700;
  for (const [a, b] of terms) { ops.push({ t: a, x: 48, y, s: 9, b: true }, { t: b, x: 250, y, s: 9 }); y -= 6; ops.push({ line: [44, y, 568, y] }); y -= 16; }
  y -= 8;
  y = para(ops, 'Financial covenants are calculated on the consolidated borrower group. Total Net Leverage Ratio means consolidated net debt at the test date divided by LTM adjusted EBITDA. This term sheet is not a commitment to lend.', y);
  ops.push({ t: FOOT, x: 40, y: 50, s: 7 });
  emit(name, ops, { doc_type: 'Term sheet', company_id: c.id, deal_id: deals.find((d) => d.company_id === c.id).deal_id, fund_id: c.fund, fiscal_quarter: '', doc_date: c.invested, title: `${c.name} credit facility term sheet` });
}

// Investment committee memos: Fund II deals (history) and the open deals in Diligence, IC review and Signed.
const MEMO = {
  PC03: { thesis: 'Buy-and-build platform in outpatient physical therapy. Acquire independent clinics at 5x to 7x EBITDA, integrate billing and scheduling, and sell the larger platform at a premium multiple. Commercial and managed care payers make up most revenue.', risks: 'Payer concentration: the top three payers are 48% of revenue, so a rate cut flows straight to EBITDA. Therapist recruiting and retention. High leverage of 6.0x at close leaves little room if acquired clinics underperform. Integration of many small acquisitions.', lev: 6.0 },
  PC01: { thesis: 'Precision machining for aerospace and medical customers with long qualification cycles. Add five-axis capacity and win share from smaller shops.', risks: 'Customer concentration in aerospace, cyclical demand, skilled machinist availability.', lev: 4.2 },
  PC02: { thesis: 'Independent clinical laboratories with sticky physician relationships. Expand test menu and add courier routes in adjacent metros.', risks: 'Reimbursement schedule changes for routine tests, competition from national labs.', lev: 4.5 },
  PC04: { thesis: 'Branded frozen meals with growing grocery distribution. Invest in brand and add club and online channels.', risks: 'Retailer concentration, input cost inflation, promotional spend.', lev: 4.0 },
  PC05: { thesis: 'Vertical scheduling software for field service businesses with high retention. Grow through price, payments add-on and mid-market sales.', risks: 'Competition from horizontal platforms, sales efficiency at higher price points.', lev: 3.6 },
  'D-201': { thesis: 'Buy-and-build platform in outpatient physical therapy across the Southeast. Acquire independent clinics at 6x to 8x EBITDA, centralize billing and scheduling, and exit as a scaled regional platform. Managed care and commercial payers are most of revenue.', risks: 'Payer concentration: the top three payers are 51% of revenue. Therapist recruiting in a tight labor market. Proposed leverage of 6.25x at close. Pace and integration of add-on acquisitions.', lev: 6.25 },
  'D-202': { thesis: 'Aftermarket pumps and parts for water utilities with a large installed base. Recurring parts revenue and price increases tied to replacement cycles.', risks: 'Municipal budget timing, steel and casting costs, a key distributor relationship.', lev: 4.5 },
  'D-203': { thesis: 'Benefits administration software for mid-size employers with net revenue retention above 110%. Add payroll integrations and partner channels.', risks: 'Competition from payroll platforms, implementation backlog, customer concentration in two industries.', lev: 5.0 },
  'D-205': { thesis: 'Regional metal service centers with value-added processing. Consolidate fragmented competitors and improve inventory turns.', risks: 'Steel price cycles affect inventory value and margins, customer concentration in construction equipment.', lev: 3.75 },
  'D-206': { thesis: 'Specialty sauces and condiments with strong velocity in grocery and growing food service sales. Expand distribution and add co-manufacturing capacity.', risks: 'Retailer slotting costs, ingredient costs, reliance on two co-manufacturers.', lev: 4.25 },
  'D-214': { thesis: 'Student information software for private schools with multi-year contracts. Cross-sell payments and admissions modules.', risks: 'School budget pressure, long sales cycles, product roadmap execution.', lev: 5.25 },
};
for (const [key, mm] of Object.entries(MEMO)) {
  const d = key.startsWith('PC') ? deals.find((x) => x.company_id === key) : deals.find((x) => x.deal_id === key);
  const c = key.startsWith('PC') ? COMPANIES.find((x) => x.id === key) : null;
  const name = `MEMO_${d.deal_id}`; const ops = [];
  const date = c ? new Date(Date.parse(c.invested) - 21 * 864e5).toISOString().slice(0, 10) : d.status_date;
  const equity = c ? c.cost : Math.round(d.ev_musd * 0.45);
  ops.push({ t: 'INVESTMENT COMMITTEE MEMORANDUM', x: 40, y: 750, s: 14, b: true }, { t: `${d.project_name}: proposed investment in ${d.target_name}`, x: 40, y: 732, s: 10 });
  ops.push({ t: `Date: ${date}    Fund: ${FUNDS.find((f) => f.fund_id === d.fund_id).fund_name}    Deal ID: ${d.deal_id}`, x: 40, y: 716, s: 8 }, { line: [40, 708, 572, 708] });
  const terms = [['Target', d.target_name], ['Sector', d.sector], ['Business', c?.desc ?? d._desc], ['Enterprise value', `$${d.ev_musd}M`], ['Entry multiple', `${d.entry_multiple.toFixed(1)}x LTM adjusted EBITDA`], ['Proposed leverage', `${mm.lev.toFixed(2)}x total net leverage at close`], ['Equity investment', `$${equity}M`]];
  let y = 688;
  for (const [a, b] of terms) { ops.push({ t: a, x: 48, y, s: 9, b: true }, { t: b, x: 200, y, s: 9 }); y -= 16; }
  y -= 8; ops.push({ t: 'INVESTMENT THESIS', x: 40, y, s: 9, b: true }); y = para(ops, mm.thesis, y - 16);
  y -= 10; ops.push({ t: 'KEY RISKS', x: 40, y, s: 9, b: true }); y = para(ops, mm.risks, y - 16);
  y -= 10; ops.push({ t: 'RECOMMENDATION', x: 40, y, s: 9, b: true });
  para(ops, c ? 'The deal team recommends approval subject to confirmatory diligence and financing.' : 'The deal team requests approval to proceed to the next stage, subject to the open diligence items above.', y - 16);
  ops.push({ t: FOOT, x: 40, y: 50, s: 7 });
  emit(name, ops, { doc_type: 'Deal memo', company_id: c?.id ?? '', deal_id: d.deal_id, fund_id: d.fund_id, fiscal_quarter: '', doc_date: date, title: `${d.project_name} investment committee memo` });
}

// ---------------------------------------------------------------------------
// Write files
// ---------------------------------------------------------------------------
for (const d of ['data/csv', 'data/docs', 'public/docs']) { rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); }
const csv = (rows) => { const cols = Object.keys(rows[0]).filter((k) => !k.startsWith('_')); const q = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }; return [cols.join(','), ...rows.map((r) => cols.map((c) => q(r[c])).join(','))].join('\n') + '\n'; };
const companies = COMPANIES.map((c) => ({ company_id: c.id, company_name: c.name, fund_id: c.fund, sector: c.sector, headquarters: c.hq, description: c.desc,
  invested_date: c.invested, cost_musd: c.cost, status: c.exit ? 'Exited' : 'Held', exit_date: c.exit ?? '', realized_musd: c.exit ? r3(c.cost * c.moic) : '', fair_value_musd: c.exit ? '' : r3(c.cost * c.fv) }));
// The generator's own report values, kept only to measure extraction accuracy (see data/README.md).
const truth = reports.map((r) => ({ company_id: r.company.id, fiscal_quarter: r.q, revenue_musd: r.revenue, ebitda_musd: r.ebitda, ltm_ebitda_musd: r.ltm, net_debt_musd: r.netDebt, ltm_interest_musd: r.interest }));
const out = { funds: FUNDS, lp_commitments: lpCommitments, capital_calls: capitalCalls, distributions, fund_nav_quarterly: navs, portfolio_companies: companies,
  company_kpis_quarterly: kpis, deals, documents: docs, report_values_keyed: truth };
for (const [name, rows] of Object.entries(out)) writeFileSync(`data/csv/${name}.csv.gz`, gzipSync(csv(rows)));
for (const [k, v] of Object.entries(files)) { writeFileSync(`data/docs/${k}.pdf`, v.pdf); writeFileSync(`public/docs/${k}.svg`, v.svg); writeFileSync(`public/docs/${k}.pdf`, v.pdf); }
console.log(Object.entries(out).map(([k, v]) => `${k}: ${v.length}`).join('\n'));
// Story checks
for (const r of reports.filter((x) => x.company.story)) console.log(r.company.id, r.q, 'EBITDA', r.ebitda, 'LTM', r.ltm, 'net debt', r.netDebt, 'lev', (r.netDebt / r.ltm).toFixed(2), 'cov', r.company.cov, 'icr', (r.ltm / r.interest).toFixed(2));
for (const r of reports.filter((x) => x.q === '2026Q3')) { const lev = r.netDebt / r.ltm, icr = r.ltm / r.interest; if (lev > r.company.cov * 0.9 || icr < r.company.icr * 1.1) console.log('headroom<10%', r.company.id, lev.toFixed(2), r.company.cov, icr.toFixed(2), r.company.icr); }
