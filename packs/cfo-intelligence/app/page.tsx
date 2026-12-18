'use client';

import { ArrowRight, GitMerge, Layers } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useFinance } from '@/components/Shell';
import { Badge, Card, ErrorBox, Kpi, monthLabel, PageHead, pct, PhoneRows, Skeleton, SourceNote, tone, usd, VarBar } from '@/components/ui';
import { useAsync } from '@/components/useAsync';
import { fetchConsolidated } from '@/lib/client';
import { type Consolidated, period, REPORT_LINES } from '@/lib/types';

const ROWS: { label: string; lines: string[]; total?: boolean }[] = [
  { label: 'Net interest income', lines: ['Net interest income'] },
  { label: 'Non-interest income', lines: ['Non-interest income'] },
  { label: 'Total revenue', lines: ['Net interest income', 'Non-interest income'], total: true },
  { label: 'Non-interest expense', lines: ['Non-interest expense'] },
  { label: 'Pre-provision net revenue', lines: ['Net interest income', 'Non-interest income', 'Non-interest expense'], total: true },
  { label: 'Provision for credit losses', lines: ['Provision for credit losses'] },
  { label: 'Pre-tax income', lines: [...REPORT_LINES], total: true },
];

function totals(c: Consolidated, lines: string[], entity?: string) {
  const xs = c.pl.filter((x) => lines.includes(x.REPORT_LINE) && (!entity || x.ENTITY_ID === entity));
  return { a: xs.reduce((s, x) => s + x.ACTUAL, 0), b: xs.reduce((s, x) => s + x.BUDGET, 0), cc: xs.reduce((s, x) => s + x.ACTUAL_CC, 0) };
}
const short = (name: string) => name.replace('Marrowind ', '').replace(', N.A.', ' N.A.');

export default function ConsolidatedPage() {
  const { period: p, persona } = useFinance();
  const { data, error, loading } = useAsync(() => fetchConsolidated(persona, p), [persona, p]);
  const [tab, setTab] = useState<'pl' | 'bs' | 'ic'>('pl');
  const [cc, setCc] = useState(false);

  return (
    <>
      <PageHead title="Consolidated results" lede={`${period(p).label}. Entity ledgers translated to USD, intercompany eliminated, against budget.`}
        right={data && <SourceNote source={data.source} latencyMs={data.latencyMs} />} />
      {error && <ErrorBox error={error} />}
      {loading && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} h={104} />)}</div>}
      {data && <Body c={data} tab={tab} setTab={setTab} cc={cc} setCc={setCc} />}
    </>
  );
}

function Body({ c, tab, setTab, cc, setCc }: { c: Consolidated; tab: string; setTab: (t: 'pl' | 'bs' | 'ic') => void; cc: boolean; setCc: (v: boolean) => void }) {
  const rev = totals(c, ['Net interest income', 'Non-interest income']);
  const nii = totals(c, ['Net interest income']);
  const nie = totals(c, ['Non-interest expense']);
  const pt = totals(c, [...REPORT_LINES]);
  const eff = -nie.a / rev.a, effB = -nie.b / rev.b;
  const openIc = c.ic.filter((x) => x.STATUS !== 'Matched');
  const cols = c.entities;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi label="Total revenue" value={usd(rev.a)} delta={rev.a - rev.b} sub={`Budget ${usd(rev.b)}`} />
        <Kpi label="Net interest income" value={usd(nii.a)} delta={nii.a - nii.b} sub={`Budget ${usd(nii.b)}`} />
        <Kpi label="Non-interest expense" value={usd(-nie.a)} delta={nie.a - nie.b} sub={`Budget ${usd(-nie.b)}`} />
        <Kpi label="Pre-tax income" value={usd(pt.a)} delta={pt.a - pt.b} sub={`Budget ${usd(pt.b)}`} />
        <Kpi label="Efficiency ratio" value={pct(eff)} sub={`Budget ${pct(effB)} · lower is better`}>
          <div className={`text-xs font-semibold num ${eff <= effB ? 'fav' : 'unfav'}`}>{eff <= effB ? '−' : '+'}{Math.abs((eff - effB) * 100).toFixed(1)} pts</div>
        </Kpi>
      </div>

      {openIc.length > 0 && (
        <div className="card p-4 flex flex-wrap gap-3 items-start" style={{ borderColor: 'var(--unfav)' }}>
          <GitMerge className="w-5 h-5 unfav shrink-0 mt-0.5" aria-hidden />
          <div className="text-sm flex-1 min-w-[220px]">
            <div className="font-semibold">{openIc.length} intercompany billing{openIc.length > 1 ? 's' : ''} not reconciled: {usd(openIc.reduce((s, x) => s + x.DIFFERENCE, 0))} of revenue is not eliminated</div>
            <div className="text-2">{openIc.map((x) => `${x.DOCUMENT_ID}: ${short(x.SELLER_NAME)} billed ${usd(x.SELLER_AMOUNT)}, ${short(x.BUYER_NAME)} booked ${usd(x.BUYER_AMOUNT)}.`).join(' ')} Eliminations post only the matched amount, so the difference stays in consolidated revenue until the booking is fixed.</div>
          </div>
          <button className="btn" onClick={() => setTab('ic')}>See matches <ArrowRight className="w-4 h-4" aria-hidden /></button>
        </div>
      )}

      <Card eyebrow="Consolidation" title={tab === 'pl' ? 'P&L by entity, eliminations and group' : tab === 'bs' ? `Balance sheet at ${monthLabel(c.bsMonth)} 2026 month-end` : 'Intercompany matches'}
        right={<div className="flex flex-wrap items-center gap-2">
          <div className="seg" role="tablist" aria-label="Statement">
            {([['pl', 'P&L'], ['bs', 'Balance sheet'], ['ic', 'Intercompany']] as const).map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} data-on={tab === k} onClick={() => setTab(k)}>{l}</button>))}
          </div>
          <Badge kind="power"><Layers className="w-3 h-3" aria-hidden />Dynamic Tables: translation and eliminations</Badge>
        </div>}>
        {tab === 'pl' && (
          <>
            <label className="flex items-center gap-2 text-xs text-2 mb-2">
              <input type="checkbox" checked={cc} onChange={(e) => setCc(e.target.checked)} />
              Show entity actuals at budget FX rates (constant currency)
            </label>
            <PhoneRows rows={ROWS.map((r) => {
              const g = totals(c, r.lines);
              const ga = cc ? g.cc : g.a;
              return { key: r.label, title: r.label, total: r.total, cells: [
                ['Group', usd(ga), 'font-semibold'], ['Budget', usd(g.b), 'text-2'], ['Variance', usd(ga - g.b, true), `font-semibold ${tone(ga - g.b)}`],
                ...cols.map((e): [string, string] => { const t = totals(c, r.lines, e.ENTITY_ID); return [e.ENTITY_ID === 'ELIM' ? 'Elims' : e.ENTITY_ID.slice(4), usd(cc ? t.cc : t.a)]; }),
              ] };
            })} />
            <div className="flex flex-wrap gap-2 mt-3 md:hidden">
              {cols.filter((e) => e.ENTITY_ID !== 'ELIM').map((e) => <Link key={e.ENTITY_ID} href={`/entity?id=${e.ENTITY_ID}`} className="chip">{e.ENTITY_ID.slice(4)} cost centers <ArrowRight className="w-3.5 h-3.5 ml-1" aria-hidden /></Link>)}
            </div>
            <div className="tbl-wrap hidden md:block">
              <table className="tbl">
                <thead><tr><th>USD</th>
                  {cols.map((e) => <th key={e.ENTITY_ID} className={e.ENTITY_ID === 'ELIM' ? '' : ''}>
                    {e.ENTITY_ID === 'ELIM' ? 'Elims' : <Link href={`/entity?id=${e.ENTITY_ID}`} className="underline decoration-dotted" title={`Drill into ${e.ENTITY_NAME}`}>{e.ENTITY_ID.slice(4)} <span className="font-normal">{e.CURRENCY}</span></Link>}</th>)}
                  <th className="cons">Group</th><th>Budget</th><th>Variance</th><th className="hidden md:table-cell" style={{ minWidth: 120 }}>vs plan</th></tr></thead>
                <tbody>
                  {ROWS.map((r) => {
                    const g = totals(c, r.lines);
                    const ga = cc ? g.cc : g.a;
                    const scale = Math.max(Math.abs(g.a), Math.abs(g.b)) * 1.1;
                    return (
                      <tr key={r.label} className={r.total ? 'total' : ''}>
                        <td>{r.label}</td>
                        {cols.map((e) => { const t = totals(c, r.lines, e.ENTITY_ID); return <td key={e.ENTITY_ID} className="num">{usd(cc ? t.cc : t.a)}</td>; })}
                        <td className="num cons font-semibold">{usd(ga)}</td>
                        <td className="num text-2">{usd(g.b)}</td>
                        <td className={`num font-semibold ${tone(ga - g.b)}`}>{usd(ga - g.b, true)}</td>
                        <td className="hidden md:table-cell"><VarBar actual={ga} plan={g.b} scale={scale} favorable={ga - g.b >= 0} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-3 mt-2">Expenses and provisions show as negative. P&L lines translate at monthly average rates; budget at fixed budget rates. <span className="hidden md:inline">Click an entity code to drill into its cost centers.</span></p>
          </>
        )}
        {tab === 'bs' && <BalanceSheet c={c} />}
        {tab === 'ic' && <IcTable c={c} />}
      </Card>

      <Card eyebrow="Trend" title="Monthly pre-tax income against budget, January to October 2026">
        <div style={{ height: 240 }}>
          <ResponsiveContainer>
            <ComposedChart data={c.trend.map((t) => ({ m: monthLabel(t.MONTH), a: +(t.ACTUAL / 1e6).toFixed(1), b: +(t.BUDGET / 1e6).toFixed(1) }))} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid stroke="var(--rule)" vertical={false} />
              <XAxis dataKey="m" tick={{ fontSize: 12, fill: 'var(--ink-3)' }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 12, fill: 'var(--ink-3)' }} tickLine={false} axisLine={false} unit="M" />
              <Tooltip formatter={(v) => `$${v}M`} contentStyle={{ background: 'var(--sheet)', border: '1px solid var(--rule)', borderRadius: 8, fontSize: 12 }} />
              <Bar dataKey="a" name="Actual" fill="var(--rail)" radius={[4, 4, 0, 0]} maxBarSize={38} />
              <Line dataKey="b" name="Budget" stroke="var(--unfav)" strokeDasharray="4 3" strokeWidth={2} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}

function BalanceSheet({ c }: { c: Consolidated }) {
  const accounts = [...new Map(c.bs.map((r) => [r.ACCOUNT, r])).values()].sort((a, b) => a.ACCOUNT.localeCompare(b.ACCOUNT));
  const cols = c.entities;
  const cell = (acct: string, e?: string) => c.bs.filter((r) => r.ACCOUNT === acct && (!e || r.ENTITY_ID === e)).reduce((s, r) => s + r.AMOUNT, 0);
  const group = (line: string, e?: string) => c.bs.filter((r) => r.REPORT_LINE === line && (!e || r.ENTITY_ID === e)).reduce((s, r) => s + r.AMOUNT, 0);
  const sections = ['Assets', 'Liabilities', 'Equity'];
  return (
    <>
      <PhoneRows rows={sections.flatMap((sec) => [
        ...accounts.filter((a) => a.REPORT_LINE === sec).map((a) => ({ key: a.ACCOUNT, title: a.ACCOUNT_NAME,
          cells: [['Group', usd(cell(a.ACCOUNT)), 'font-semibold'] as [string, string, string], ...cols.map((e): [string, string] => [e.ENTITY_ID === 'ELIM' ? 'Elims' : e.ENTITY_ID.slice(4), usd(cell(a.ACCOUNT, e.ENTITY_ID))])] })),
        { key: `${sec}-t`, title: `Total ${sec.toLowerCase()}`, total: true,
          cells: [['Group', usd(group(sec)), 'font-semibold'] as [string, string, string], ...cols.map((e): [string, string] => [e.ENTITY_ID === 'ELIM' ? 'Elims' : e.ENTITY_ID.slice(4), usd(group(sec, e.ENTITY_ID))])] },
      ])} />
      <div className="tbl-wrap hidden md:block">
        <table className="tbl">
          <thead><tr><th>USD</th>{cols.map((e) => <th key={e.ENTITY_ID}>{e.ENTITY_ID === 'ELIM' ? 'Elims' : e.ENTITY_ID.slice(4)}</th>)}<th className="cons">Group</th></tr></thead>
          <tbody>
            {sections.map((sec) => (
              <FragmentRows key={sec} rows={[
                ...accounts.filter((a) => a.REPORT_LINE === sec).map((a) => (
                  <tr key={a.ACCOUNT}><td>{a.ACCOUNT_NAME}</td>{cols.map((e) => <td key={e.ENTITY_ID} className="num">{usd(cell(a.ACCOUNT, e.ENTITY_ID))}</td>)}<td className="num cons">{usd(cell(a.ACCOUNT))}</td></tr>)),
                <tr key={`${sec}-t`} className="total"><td>Total {sec.toLowerCase()}</td>{cols.map((e) => <td key={e.ENTITY_ID} className="num">{usd(group(sec, e.ENTITY_ID))}</td>)}<td className="num cons">{usd(group(sec))}</td></tr>,
              ]} />
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-3 mt-2">Simplified: every balance sheet line translates at the month-end rate, so there is no separate translation reserve. Intercompany receivables and payables eliminate by the matched amount.</p>
    </>
  );
}
function FragmentRows({ rows }: { rows: React.ReactNode[] }) { return <>{rows}</>; }

function IcTable({ c }: { c: Consolidated }) {
  if (!c.ic.length) return <p className="text-sm text-2">No intercompany billings are visible to this role for the period.</p>;
  return (
    <>
    <PhoneRows rows={c.ic.map((x) => ({ key: x.DOCUMENT_ID, title: <span className="num">{x.DOCUMENT_ID}</span>,
      sub: <>{monthLabel(x.MONTH)} · billed to {short(x.BUYER_NAME)} · <Badge kind={x.STATUS === 'Matched' ? 'fav' : 'unfav'}>{x.STATUS}</Badge>{x.NOTE && <div className="mt-1">{x.NOTE}</div>}</>,
      cells: [['Seller billed', usd(x.SELLER_AMOUNT, false, 2)], ['Buyer booked', usd(x.BUYER_AMOUNT, false, 2)], ['Eliminated', usd(x.MATCHED_AMOUNT, false, 2)],
        ['Difference', usd(x.DIFFERENCE, false, 2), x.DIFFERENCE ? 'unfav font-semibold' : '']] }))} />
    <div className="tbl-wrap hidden md:block">
      <table className="tbl">
        <thead><tr><th>Document</th><th style={{ textAlign: 'left' }}>Month</th><th style={{ textAlign: 'left' }}>Billed to</th><th>Seller billed</th><th>Buyer booked</th><th>Eliminated</th><th>Difference</th><th style={{ textAlign: 'left' }}>Status</th></tr></thead>
        <tbody>
          {c.ic.map((x) => (
            <tr key={x.DOCUMENT_ID}>
              <td className="num">{x.DOCUMENT_ID}</td><td style={{ textAlign: 'left' }}>{monthLabel(x.MONTH)}</td><td style={{ textAlign: 'left' }}>{short(x.BUYER_NAME)}</td>
              <td className="num">{usd(x.SELLER_AMOUNT, false, 2)}</td><td className="num">{usd(x.BUYER_AMOUNT, false, 2)}</td><td className="num">{usd(x.MATCHED_AMOUNT, false, 2)}</td>
              <td className={`num ${x.DIFFERENCE ? 'unfav font-semibold' : ''}`}>{usd(x.DIFFERENCE, false, 2)}</td>
              <td style={{ textAlign: 'left' }}><Badge kind={x.STATUS === 'Matched' ? 'fav' : 'unfav'}>{x.STATUS}</Badge>{x.NOTE && <div className="text-xs text-3 mt-1 whitespace-normal" style={{ maxWidth: 260 }}>{x.NOTE}</div>}</td>
            </tr>))}
        </tbody>
      </table>
    </div>
    </>
  );
}
