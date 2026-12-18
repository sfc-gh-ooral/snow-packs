'use client';

import { ArrowDownRight, ArrowUpRight, ChevronDown, ChevronUp, Globe2, TableProperties, TrendingDown, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Area, AreaChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Drawer, ErrorBox, Kpi, PageHeader, Skeleton, SourceTag, TierPill, fmt, usd } from '@/components/ui';
import { useAsync } from '@/components/useAsync';
import { data } from '@/lib/client';
import type { ConsumerSummary, Signal, WeeklyPoint } from '@/lib/dpp-data';

const TABLES = ['DAILY_PRICES', 'ESG_SCORES', 'FUNDAMENTALS_QUARTERLY', 'COMPANY_REFERENCE', 'CREDIT_EVENTS'];
const TABLE_LABEL: Record<string, string> = {
  DAILY_PRICES: 'Daily prices', ESG_SCORES: 'ESG scores', FUNDAMENTALS_QUARTERLY: 'Fundamentals', COMPANY_REFERENCE: 'Company reference', CREDIT_EVENTS: 'Credit events',
};
const TABLE_COLOR: Record<string, string> = {
  DAILY_PRICES: 'var(--slate)', ESG_SCORES: 'var(--jade)', FUNDAMENTALS_QUARTERLY: 'var(--copper)', COMPANY_REFERENCE: '#8A7F6A', CREDIT_EVENTS: 'var(--danger)',
};
const SIGNAL: Record<Signal['signal'], { icon: typeof TrendingUp; pill: string; title: string }> = {
  Upsell: { icon: TrendingUp, pill: 'pill-copper', title: 'Upsell: reads of columns above their tier' },
  'Churn risk': { icon: TrendingDown, pill: 'pill-danger', title: 'Churn risk: usage drop before renewal' },
  'Unused table': { icon: TableProperties, pill: 'pill-slate', title: 'Unused: retire or rethink' },
  Concentration: { icon: Globe2, pill: 'pill-jade', title: 'Concentration: one dataset drives a region' },
};

function WeeklyChart({ points, height = 260 }: { points: WeeklyPoint[]; height?: number }) {
  const present = TABLES.filter((t) => points.some((p) => p[t] != null));
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="week" tick={{ fontSize: 11, fill: 'var(--muted)' }} tickFormatter={(w: string) => w.slice(5)} minTickGap={24} />
          <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v))} />
          <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }}
            labelFormatter={(w) => `Week of ${w}`} formatter={(v, n) => [fmt(Number(v)), TABLE_LABEL[String(n)] ?? String(n)]} />
          <Legend formatter={(n: string) => <span style={{ color: 'var(--ink-2)', fontSize: 12 }}>{TABLE_LABEL[n] ?? n}</span>} />
          {present.map((t) => <Area key={t} type="monotone" dataKey={t} stackId="1" stroke={TABLE_COLOR[t]} fill={TABLE_COLOR[t]} fillOpacity={0.55} isAnimationActive={false} />)}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function ConsumerDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data: d, error, loading } = useAsync(() => (id ? data.consumer(id) : Promise.resolve(null)), [id]);
  const c = d?.consumer;
  const totals = useMemo(() => (d ? d.weekly.map((w) => ({ week: w.week, reads: TABLES.reduce((s, t) => s + Number(w[t] ?? 0), 0) })) : []), [d]);
  return (
    <Drawer open={!!id} onClose={onClose} title={c?.consumerName ?? 'Subscriber'}>
      {error && <ErrorBox error={error} />}
      {loading && <Skeleton h={300} />}
      {c && d && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2 text-xs"><TierPill tier={c.tier} /><span className="pill pill-line">{c.region}</span><span className="pill pill-line">{c.segment}</span>
            <span className="pill pill-line">since {c.customerSince}</span><SourceTag p={d.provenance} /></div>
          <div className="grid grid-cols-3 gap-2">
            <div className="inset p-3"><div className="eyebrow">Reads, 30 days</div><div className="serif text-2xl tabular">{fmt(c.reads30d)}</div></div>
            <div className="inset p-3"><div className="eyebrow">vs prior</div><div className="serif text-2xl tabular" style={{ color: (c.changePct ?? 0) < -30 ? 'var(--danger)' : undefined }}>{c.changePct == null ? '—' : `${c.changePct > 0 ? '+' : ''}${c.changePct}%`}</div></div>
            <div className="inset p-3"><div className="eyebrow">Renewal</div><div className="serif text-2xl tabular">{c.daysToRenewal}d</div><div className="text-xs muted">{c.renewalDate}</div></div>
          </div>
          <div>
            <div className="eyebrow mb-2">Weekly reads since June</div>
            <div style={{ height: 180 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={totals} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="week" tick={{ fontSize: 10, fill: 'var(--muted)' }} tickFormatter={(w: string) => w.slice(5)} minTickGap={20} />
                  <YAxis tick={{ fontSize: 10, fill: 'var(--muted)' }} />
                  <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }} labelFormatter={(w) => `Week of ${w}`} formatter={(v) => [fmt(Number(v)), 'Reads']} />
                  <Line type="monotone" dataKey="reads" stroke="var(--jade)" strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div>
            <div className="eyebrow mb-2">Most-read columns, last 30 days</div>
            <div className="card scroll-x">
              <table className="tbl">
                <thead><tr><th>Column</th><th className="text-right">Reads</th></tr></thead>
                <tbody>{d.topColumns.map((t) => (
                  <tr key={t.table + t.column}>
                    <td><code className="text-xs break-all">{t.table}.{t.column}</code><div className="mt-1 flex flex-wrap gap-1"><TierPill tier={t.minTier} />{t.masked && <span className="masked">returned masked</span>}</div></td>
                    <td className="text-right tabular">{fmt(t.reads30d)}</td>
                  </tr>))}</tbody>
              </table>
            </div>
          </div>
          {c.maskedReads30d > 0 && <p className="text-sm inset p-3"><strong>Upsell conversation:</strong> {fmt(c.maskedReads30d)} reads of {c.maskedColumns} in 30 days came back masked at the {c.tier} tier.</p>}
          {(c.changePct ?? 0) <= -50 && c.daysToRenewal <= 120 && <p className="text-sm inset p-3"><strong>Renewal risk:</strong> usage fell {Math.abs(c.changePct ?? 0)}% with {c.daysToRenewal} days to renewal.</p>}
        </div>
      )}
    </Drawer>
  );
}

type SortKey = 'consumerName' | 'tier' | 'reads30d' | 'changePct' | 'maskedReads30d' | 'daysToRenewal';

export default function UsagePage() {
  const { data: u, error, loading } = useAsync(() => data.usage(), []);
  const [open, setOpen] = useState<string | null>(null);
  const [sort, setSort] = useState<{ k: SortKey; asc: boolean }>({ k: 'changePct', asc: true });

  const rows = useMemo(() => {
    if (!u) return [];
    const val = (c: ConsumerSummary) => (sort.k === 'tier' ? ['Basic', 'Standard', 'Premium'].indexOf(c.tier) : (c[sort.k] ?? 0));
    return [...u.consumers].sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * (sort.asc ? 1 : -1); });
  }, [u, sort]);
  const th = (k: SortKey, label: string, right = false) => (
    <th className={right ? 'text-right' : ''} aria-sort={sort.k === k ? (sort.asc ? 'ascending' : 'descending') : 'none'}>
      <button className="inline-flex items-center gap-0.5 uppercase" onClick={() => setSort((s) => ({ k, asc: s.k === k ? !s.asc : k === 'consumerName' || k === 'daysToRenewal' }))}>
        {label}{sort.k === k && (sort.asc ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
      </button>
    </th>
  );

  const k = u && (() => {
    const reads = u.consumers.reduce((s, c) => s + c.reads30d, 0);
    const prior = u.consumers.reduce((s, c) => s + c.priorAvg30d, 0);
    return {
      reads, change: Math.round((1000 * (reads - prior)) / prior) / 10,
      acv: u.consumers.reduce((s, c) => s + c.annualFeeUsd, 0),
      upsell: u.signals.filter((s) => s.signal === 'Upsell').reduce((s, x) => s + (x.valueUsd ?? 0), 0),
      risk: u.signals.filter((s) => s.signal === 'Churn risk').reduce((s, x) => s + (x.valueUsd ?? 0), 0),
    };
  })();
  const regions = u ? [...new Set(u.regions.map((r) => r.region))] : [];

  return (
    <>
      <PageHeader title="Usage and revenue"
        sub="Which subscribers use what, down to the column, and the signals that follow: upsell, churn risk, unused data and regional concentration."
        powered={['Listing usage (simulated)', 'SQL views']}>
        <SourceTag p={u?.provenance} />
      </PageHeader>
      <p className="text-xs muted -mt-3 mb-5 max-w-3xl">Usage is a simulated log shaped like the provider&apos;s listing access history, because the shares here have no consumer accounts. Fees are synthetic list prices used only to size the signals.</p>

      {error && <ErrorBox error={error} />}
      {loading && <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={96} />)}</div>}
      {u && k && (
        <div className="space-y-6">
          <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
            <Kpi label="Column reads, 30 days" value={fmt(k.reads)} note={`${k.change > 0 ? '+' : ''}${k.change}% vs prior 90-day average`} />
            <Kpi label="Annual contract value" value={usd(k.acv)} note={`${u.consumers.length} subscribers, list prices`} />
            <Kpi label="Upsell potential" value={usd(k.upsell)} note="to Premium, from masked reads" tone="copper" />
            <Kpi label="Renewal at risk" value={usd(k.risk)} note="usage down 50%+ within 120 days of renewal" tone="danger" />
          </div>

          <section aria-labelledby="sig-h">
            <h2 id="sig-h" className="serif text-2xl mb-3">Signals</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {u.signals.map((s) => {
                const S = SIGNAL[s.signal];
                const clickable = /^C\d{2}$/.test(s.subjectId);
                const Inner = (
                  <>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className={`pill ${S.pill}`}><S.icon className="w-3 h-3" aria-hidden />{s.signal}</span>
                      {s.valueUsd != null && <span className="text-sm tabular text-2">{usd(s.valueUsd)}</span>}
                    </div>
                    <div className="font-semibold">{TABLE_LABEL[s.subject] ?? s.subject}</div>
                    <div className="text-sm text-2 mt-0.5">{s.evidence}</div>
                    <div className="text-xs muted mt-2">{S.title}</div>
                  </>
                );
                return clickable
                  ? <button key={s.signal + s.subjectId} className="card p-4 text-left fade-up hover:border-[var(--jade)]" onClick={() => setOpen(s.subjectId)}>{Inner}</button>
                  : <div key={s.signal + s.subjectId} className="card p-4 fade-up">{Inner}</div>;
              })}
            </div>
          </section>

          <section className="card p-5" aria-labelledby="wk-h">
            <h2 id="wk-h" className="serif text-2xl mb-1">Weekly reads by dataset</h2>
            <p className="text-sm text-2 mb-3">All subscribers, since June. Credit events never appear: nobody reads them.</p>
            <WeeklyChart points={u.weekly} />
          </section>

          <section className="card p-5" aria-labelledby="cons-h">
            <h2 id="cons-h" className="serif text-2xl mb-1">Subscribers</h2>
            <p className="text-sm text-2 mb-3">Select a subscriber for its trend and most-read columns.</p>
            <ul className="md:hidden space-y-2">
              {rows.map((c) => (
                <li key={c.consumerId}>
                  <button className="inset w-full text-left p-3" onClick={() => setOpen(c.consumerId)}>
                    <div className="flex items-center justify-between gap-2"><span className="font-medium">{c.consumerName}</span><TierPill tier={c.tier} /></div>
                    <div className="text-xs muted mb-2">{c.segment} · {c.region}</div>
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                      <dt className="text-2">Reads 30d</dt><dd className="text-right tabular">{fmt(c.reads30d)}</dd>
                      <dt className="text-2">Change</dt><dd className="text-right tabular" style={{ color: (c.changePct ?? 0) <= -50 ? 'var(--danger)' : undefined }}>{c.changePct}%</dd>
                      <dt className="text-2">Masked reads</dt><dd className="text-right tabular">{fmt(c.maskedReads30d ?? 0)}</dd>
                      <dt className="text-2">Renewal</dt><dd className="text-right tabular">{c.daysToRenewal}d</dd>
                    </dl>
                  </button>
                </li>))}
            </ul>
            <div className="scroll-x hidden md:block">
              <table className="tbl min-w-[760px]">
                <thead><tr>{th('consumerName', 'Subscriber')}{th('tier', 'Tier')}<th>Region</th>{th('reads30d', 'Reads 30d', true)}{th('changePct', 'Change', true)}{th('maskedReads30d', 'Masked reads', true)}{th('daysToRenewal', 'Renewal', true)}</tr></thead>
                <tbody>{rows.map((c) => (
                  <tr key={c.consumerId} className="clickable" onClick={() => setOpen(c.consumerId)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(c.consumerId); } }}>
                    <td className="font-medium">{c.consumerName}<div className="text-xs muted">{c.segment}</div></td>
                    <td><TierPill tier={c.tier} /></td><td className="text-2">{c.region}</td>
                    <td className="text-right tabular">{fmt(c.reads30d)}</td>
                    <td className="text-right tabular" style={{ color: (c.changePct ?? 0) <= -50 ? 'var(--danger)' : undefined }}>
                      <span className="inline-flex items-center gap-0.5">{(c.changePct ?? 0) < 0 ? <ArrowDownRight className="w-3.5 h-3.5" aria-hidden /> : <ArrowUpRight className="w-3.5 h-3.5" aria-hidden />}{c.changePct}%</span></td>
                    <td className="text-right tabular">{c.maskedReads30d ? <span className="masked">{fmt(c.maskedReads30d)}</span> : <span className="muted">0</span>}</td>
                    <td className="text-right tabular">{c.daysToRenewal}d</td>
                  </tr>))}</tbody>
              </table>
            </div>
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="card p-5" aria-labelledby="reg-h">
              <h2 id="reg-h" className="serif text-2xl mb-1">Region by dataset</h2>
              <p className="text-sm text-2 mb-3">Share of each region&apos;s reads, last 90 days.</p>
              <div className="scroll-x">
                <table className="tbl">
                  <thead><tr><th>Dataset</th>{regions.map((r) => <th key={r} className="text-right">{r}</th>)}</tr></thead>
                  <tbody>{TABLES.slice(0, 4).map((t) => (
                    <tr key={t}><td>{TABLE_LABEL[t]}</td>{regions.map((r) => {
                      const v = u.regions.find((x) => x.region === r && x.table === t)?.sharePct ?? 0;
                      return <td key={r} className="text-right tabular" style={{ background: `color-mix(in srgb, var(--jade) ${Math.min(45, Math.round(v * 0.55))}%, transparent)`, fontWeight: v >= 60 ? 700 : undefined }}>{v.toFixed(1)}%</td>;
                    })}</tr>))}</tbody>
                </table>
              </div>
            </section>
            <section className="card p-5" aria-labelledby="col-h">
              <h2 id="col-h" className="serif text-2xl mb-1">Column reads, 90 days</h2>
              <p className="text-sm text-2 mb-3">Least-read first. Zero-read columns are candidates to retire.</p>
              <div className="scroll-x max-h-[360px] overflow-y-auto">
                <table className="tbl">
                  <thead><tr><th>Column</th><th className="text-right">Reads</th><th className="text-right">Subs</th></tr></thead>
                  <tbody>{[...u.columns].sort((a, b) => a.reads90d - b.reads90d).map((c) => (
                    <tr key={c.table + c.column}>
                      <td><code className="text-xs break-all">{c.table}.{c.column}</code><div className="mt-1 flex flex-wrap gap-1"><TierPill tier={c.minTier} />{c.maskedReads90d > 0 && <span className="masked">{fmt(c.maskedReads90d)} masked</span>}</div></td>
                      <td className="text-right tabular" style={{ color: c.reads90d === 0 ? 'var(--danger)' : undefined }}>{fmt(c.reads90d)}</td>
                      <td className="text-right tabular">{c.consumers90d}</td>
                    </tr>))}</tbody>
                </table>
              </div>
            </section>
          </div>
        </div>
      )}
      <ConsumerDrawer id={open} onClose={() => setOpen(null)} />
    </>
  );
}
