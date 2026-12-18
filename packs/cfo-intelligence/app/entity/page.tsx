'use client';

import { ArrowLeft, Users } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useFinance } from '@/components/Shell';
import { Badge, Card, ErrorBox, Kpi, monthLabel, PageHead, PhoneRows, Skeleton, SourceNote, tone, usd, VarBar } from '@/components/ui';
import { useAsync } from '@/components/useAsync';
import { fetchEntity } from '@/lib/client';
import { type EntityDetail, period, REPORT_LINES } from '@/lib/types';

export default function EntityPage() {
  return <Suspense fallback={<Skeleton h={300} />}><Entity /></Suspense>;
}

function Entity() {
  const id = useSearchParams().get('id') ?? 'MFG-US';
  const { period: p, persona } = useFinance();
  const { data, error, loading } = useAsync(() => fetchEntity(persona, p, id), [persona, p, id]);
  return (
    <>
      <Link href="/" className="inline-flex items-center gap-1 text-sm text-2 mb-3 hover:underline"><ArrowLeft className="w-4 h-4" aria-hidden />Consolidated</Link>
      {error && <ErrorBox error={error} />}
      {loading && <Skeleton h={320} />}
      {data && <Body d={data} />}
    </>
  );
}

function Body({ d }: { d: EntityDetail }) {
  const SHORT_LINE: Record<string, string> = { 'Net interest income': 'NII', 'Non-interest income': 'Fees', 'Non-interest expense': 'Expense', 'Provision for credit losses': 'Provision' };
  const ccs = [...new Map(d.rows.map((r) => [r.COST_CENTER_ID, r])).values()];
  const sumOf = (xs: typeof d.rows) => ({ a: xs.reduce((s, x) => s + x.ACTUAL, 0), b: xs.reduce((s, x) => s + x.BUDGET, 0), cc: xs.reduce((s, x) => s + x.ACTUAL_CC, 0) });
  const all = sumOf(d.rows);
  const line = (l: string) => sumOf(d.rows.filter((r) => r.REPORT_LINE === l));
  const rev = sumOf(d.rows.filter((r) => r.REPORT_LINE === 'Net interest income' || r.REPORT_LINE === 'Non-interest income'));
  const nie = line('Non-interest expense');
  const ranked = ccs.map((c) => ({ c, t: sumOf(d.rows.filter((r) => r.COST_CENTER_ID === c.COST_CENTER_ID)) }))
    .sort((x, y) => (x.t.a - x.t.b) - (y.t.a - y.t.b));
  const scale = Math.max(...ranked.map((r) => Math.max(Math.abs(r.t.a), Math.abs(r.t.b)))) * 1.05;
  const foreign = d.entity.CURRENCY !== 'USD';

  return (
    <div className="space-y-5">
      <PageHead title={d.entity.ENTITY_NAME} lede={`${period(d.period).label}. Reporting currency ${d.entity.CURRENCY}${d.entity.CURRENCY === 'USD' ? '' : ', translated to USD'}. Cost centers ranked by variance to budget.`}
        right={<SourceNote source={d.source} />} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Revenue" value={usd(rev.a)} delta={rev.a - rev.b} />
        <Kpi label="Non-interest expense" value={usd(-nie.a)} delta={nie.a - nie.b} />
        <Kpi label="Pre-tax contribution" value={usd(all.a)} delta={all.a - all.b} />
        {foreign
          ? <Kpi label="Revenue at budget FX" value={usd(rev.cc)} delta={rev.cc - rev.b} deltaLabel="constant-currency vs budget" sub={`FX translation effect ${usd(rev.a - rev.cc, true)}`} />
          : <Kpi label="Provision" value={usd(-line('Provision for credit losses').a)} delta={line('Provision for credit losses').a - line('Provision for credit losses').b} />}
      </div>
      {foreign && Math.abs(rev.a - rev.cc) > 1e6 && (rev.cc - rev.b) < 0 && (
        <div className="card p-4 text-sm" style={{ borderColor: 'var(--unfav)' }}>
          <span className="font-semibold">FX is masking a miss.</span> Revenue is {usd(rev.a - rev.b, true)} to budget as reported, but {usd(rev.cc - rev.b, true)} at budget exchange rates: translation added {usd(rev.a - rev.cc)}.
        </div>
      )}
      <Card eyebrow="Cost centers" title="Contribution by cost center against budget">
        <PhoneRows rows={ranked.map(({ c, t }) => ({ key: c.COST_CENTER_ID, title: c.COST_CENTER_NAME, sub: `${c.COST_CENTER_ID}${c.VENDOR ? ` · Vendor: ${c.VENDOR}` : ''}`,
          cells: [['Variance', usd(t.a - t.b, true), `font-semibold ${tone(t.a - t.b)}`], ['Total', usd(t.a), 'font-semibold'], ['Budget', usd(t.b), 'text-2'],
            ...REPORT_LINES.map((l): [string, string] => { const x = d.rows.find((r) => r.COST_CENTER_ID === c.COST_CENTER_ID && r.REPORT_LINE === l); return [SHORT_LINE[l], x ? usd(x.ACTUAL) : '—']; }),
            ['FTE', c.FTE_ACTUAL === null ? '—' : `${c.FTE_ACTUAL} / ${c.FTE_BUDGET}`, 'text-2']] }))} />
        <div className="tbl-wrap hidden md:block">
          <table className="tbl">
            <thead><tr><th>Cost center</th>{REPORT_LINES.map((l) => <th key={l}>{SHORT_LINE[l]}</th>)}<th>Total</th><th>Budget</th><th>Variance</th><th style={{ minWidth: 110 }}>vs plan</th><th>FTE</th></tr></thead>
            <tbody>
              {ranked.map(({ c, t }) => (
                <tr key={c.COST_CENTER_ID}>
                  <td><div className="font-semibold">{c.COST_CENTER_NAME}</div><div className="text-xs text-3">{c.COST_CENTER_ID}{c.VENDOR ? ` · Vendor: ${c.VENDOR}` : ''}</div></td>
                  {REPORT_LINES.map((l) => { const x = d.rows.find((r) => r.COST_CENTER_ID === c.COST_CENTER_ID && r.REPORT_LINE === l); return <td key={l} className="num">{x ? usd(x.ACTUAL) : '—'}</td>; })}
                  <td className="num font-semibold">{usd(t.a)}</td><td className="num text-2">{usd(t.b)}</td>
                  <td className={`num font-semibold ${tone(t.a - t.b)}`}>{usd(t.a - t.b, true)}</td>
                  <td><VarBar actual={t.a} plan={t.b} scale={scale} favorable={t.a - t.b >= 0} /></td>
                  <td className="num text-2">{c.FTE_ACTUAL === null ? '—' : <span title={`Budget ${c.FTE_BUDGET}`}>{c.FTE_ACTUAL} <span className="text-3">/ {c.FTE_BUDGET}</span></span>}</td>
                </tr>))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-3 mt-2 flex items-center gap-1.5"><Users className="w-3.5 h-3.5" aria-hidden />NII is net interest income; Fees is non-interest income. FTE shows average actual / budget headcount for the period. A cost center with no staff is run by an outsourced vendor.</p>
      </Card>
      <Card eyebrow="Trend" title="Monthly pre-tax contribution, actual and budget (USD)" right={<Badge>{d.entity.ENTITY_ID}</Badge>}>
        <div style={{ height: 220 }}>
          <ResponsiveContainer>
            <BarChart data={d.months.map((m) => ({ m: monthLabel(m.MONTH), a: +(m.ACTUAL / 1e6).toFixed(1), b: +(m.BUDGET / 1e6).toFixed(1) }))} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid stroke="var(--rule)" vertical={false} />
              <XAxis dataKey="m" tick={{ fontSize: 12, fill: 'var(--ink-3)' }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 12, fill: 'var(--ink-3)' }} tickLine={false} axisLine={false} unit="M" />
              <Tooltip formatter={(v) => `$${v}M`} contentStyle={{ background: 'var(--sheet)', border: '1px solid var(--rule)', borderRadius: 8, fontSize: 12 }} />
              <Bar dataKey="b" name="Budget" fill="var(--plan)" opacity={0.45} radius={[4, 4, 0, 0]} maxBarSize={26} />
              <Bar dataKey="a" name="Actual" fill="var(--rail)" radius={[4, 4, 0, 0]} maxBarSize={26} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
