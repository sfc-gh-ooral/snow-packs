'use client';

import { FileText } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Drawer } from '@/components/Drawer';
import { ErrorNote, Ledger, Skeleton, SourceBadge, Stat, StatusPill, musd, pct, qLabel, times } from '@/components/ui';
import { useAsync } from '@/components/useAsync';
import { useParam } from '@/components/useParam';
import { data } from '@/lib/client';
import type { MonitorRow } from '@/lib/types';

function Gauge({ value, limit, kind }: { value: number; limit: number; kind: 'max' | 'min' }) {
  // Position of the value against its covenant on a 0 to 1.5x-limit scale.
  const scale = limit * 1.5;
  const bad = kind === 'max' ? value > limit : value < limit;
  return (
    <div className="relative h-2 w-24" style={{ background: 'var(--surface-2)' }} aria-hidden>
      <div className="absolute inset-y-0 left-0" style={{ width: `${Math.min(100, (value / scale) * 100)}%`, background: bad ? 'var(--breach)' : 'var(--slate)' }} />
      <div className="absolute -inset-y-1 w-px" style={{ left: `${(limit / scale) * 100}%`, background: 'var(--ink)' }} />
    </div>
  );
}

function CompanyDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: c, error } = useAsync(() => data.company(id), [id]);
  return (
    <Drawer title={c?.row.company ?? 'Company'} onClose={onClose}>
      {error && <ErrorNote error={error} />}
      {!c && !error && <Skeleton lines={10} />}
      {c && (
        <>
          <p className="text-sm text-2">{c.row.sector} · {c.hq} · {c.row.fundName}, invested {c.invested}. The company provides {c.description}.</p>
          <div className="flex flex-wrap gap-2"><StatusPill status={c.row.covenantStatus} /><StatusPill status={c.row.planStatus} /><SourceBadge p={c} what="KPI_QUARTERLY · COMPANY_MONITOR" /></div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat label="Net leverage" value={times(c.row.netLeverage)} note={`Max ${times(c.row.maxLeverage)}`} tone={c.row.netLeverage > c.row.maxLeverage ? 'breach' : undefined} />
            <Stat label="Interest cover" value={times(c.row.coverage)} note={`Min ${times(c.row.minCoverage)}`} tone={c.row.coverage < c.row.minCoverage ? 'breach' : undefined} />
            <Stat label="Net debt" value={musd(c.netDebt)} note={qLabel(c.row.testQuarter)} />
            <Stat label="LTM EBITDA" value={musd(c.ltmEbitda)} note={qLabel(c.row.testQuarter)} />
          </div>
          <Ledger title="EBITDA: plan and actual" sub="Bars are actuals. Q2 and Q3 2026 were read from company report PDFs with AI_EXTRACT.">
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={c.kpis.map((k) => ({ ...k, label: qLabel(k.quarter), fromPdf: k.source.startsWith('Company report') ? k.actualEbitda : null, fromSystem: k.source.startsWith('Company report') ? null : k.actualEbitda }))} margin={{ left: 0, right: 8, top: 8 }}>
                  <CartesianGrid stroke="var(--rule)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--ink-3)' }} tickLine={false} axisLine={{ stroke: 'var(--rule-2)' }} />
                  <YAxis tickFormatter={(v: number) => `$${v}M`} tick={{ fontSize: 11, fill: 'var(--ink-3)' }} width={50} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--rule-2)', fontSize: 12 }} formatter={(v) => (v === null ? '—' : musd(Number(v)))} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar isAnimationActive={false} dataKey="fromSystem" name="Actual (portfolio system)" stackId="a" fill="var(--slate)" />
                  <Bar isAnimationActive={false} dataKey="fromPdf" name="Actual (company report)" stackId="a" fill="var(--brass)" />
                  <Line isAnimationActive={false} dataKey="planEbitda" name="Plan" stroke="var(--ink)" strokeDasharray="4 3" strokeWidth={1.5} dot={{ r: 2 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <ul className="md:hidden mt-3 text-sm">{c.kpis.map((k) => (
              <li key={k.quarter} className="py-2 border-b" style={{ borderColor: 'var(--rule)' }}>
                <div className="flex items-baseline justify-between gap-3"><span className="font-semibold">{qLabel(k.quarter)}</span>
                  <span className="mono" style={k.vsPlan !== null && k.vsPlan < -5 ? { color: 'var(--breach)', fontWeight: 700 } : undefined}>{pct(k.vsPlan, 1, true)} vs plan</span></div>
                <div className="mono text-xs text-2 mt-0.5">Plan {musd(k.planEbitda)} · Actual {musd(k.actualEbitda)}</div>
                <div className="text-xs mt-0.5" style={{ overflowWrap: 'anywhere' }}>{k.file ? <Link className="underline mono" href={`/documents/?file=${k.file}`}>{k.file}</Link> : <span className="muted">{k.source}</span>}</div>
              </li>
            ))}</ul>
            <div className="scroll-x mt-3 hidden md:block">
              <table className="tbl min-w-[520px]">
                <thead><tr><th>Quarter</th><th className="num">Plan</th><th className="num">Actual</th><th className="num">vs plan</th><th>Source</th></tr></thead>
                <tbody>{c.kpis.map((k) => (
                  <tr key={k.quarter}><td>{qLabel(k.quarter)}</td><td className="num">{musd(k.planEbitda)}</td><td className="num">{musd(k.actualEbitda)}</td>
                    <td className="num" style={k.vsPlan !== null && k.vsPlan < -5 ? { color: 'var(--breach)', fontWeight: 700 } : undefined}>{pct(k.vsPlan, 1, true)}</td>
                    <td className="text-xs">{k.file ? <Link className="underline mono" href={`/documents/?file=${k.file}`}>{k.file}</Link> : <span className="muted">{k.source}</span>}</td></tr>
                ))}</tbody>
              </table>
            </div>
          </Ledger>
          <Ledger title="Covenant test" sub="Limits from the credit term sheet; figures from the latest company report">
            <dl className="grid sm:grid-cols-[12rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
              <div className="contents"><dt className="smallcaps">Total net leverage</dt><span className="mono">{musd(c.netDebt)} / {musd(c.ltmEbitda)} = {times(c.row.netLeverage)} vs max {times(c.row.maxLeverage)} ({pct(c.row.leverageHeadroom, 1, true)} headroom)</span></div>
              <div className="contents"><dt className="smallcaps">Interest coverage</dt><span className="mono">{musd(c.ltmEbitda)} / {musd(c.ltmInterest)} = {times(c.row.coverage)} vs min {times(c.row.minCoverage)} ({pct(c.row.coverageHeadroom, 1, true)} headroom)</span></div>
              <div className="contents"><dt className="smallcaps">Sources</dt><span className="flex flex-wrap gap-3 text-xs">
                <Link className="underline mono inline-flex items-center gap-1" href={`/documents/?file=${c.row.termSheetFile}`}><FileText className="w-3 h-3" aria-hidden />{c.row.termSheetFile}</Link>
                <Link className="underline mono inline-flex items-center gap-1" href={`/documents/?file=${c.row.reportFile}`}><FileText className="w-3 h-3" aria-hidden />{c.row.reportFile}</Link></span></div>
            </dl>
          </Ledger>
          <Ledger title="Management commentary" sub={`Summarized by AI_EXTRACT from ${c.row.reportFile}`}><p className="text-sm text-2">{c.row.commentary}</p></Ledger>
        </>
      )}
    </Drawer>
  );
}

export default function MonitoringPage() {
  const { data: m, error } = useAsync(() => data.monitor(), []);
  const [company, setCompany] = useParam('company');
  const [fund, setFund] = useState('All');
  const rows = useMemo(() => (m?.rows ?? []).filter((r) => fund === 'All' || r.fundId === fund), [m, fund]);
  if (error) return <ErrorNote error={error} />;
  const count = (f: (r: MonitorRow) => boolean) => m?.rows.filter(f).length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="serif text-[28px] leading-tight">Portfolio monitoring</h1>
          <p className="text-sm muted">Covenant tests and plan status for every held company, breaches first. Latest quarter: Q3 2026.</p>
        </div>
        <SourceBadge p={m} what="COMPANY_MONITOR" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {m ? <>
          <Stat label="Covenant breaches" value={count((r) => r.covenantStatus === 'BREACH')} tone={count((r) => r.covenantStatus === 'BREACH') ? 'breach' : 'ok'} note="Leverage above max or coverage below min" />
          <Stat label="Missed plan twice" value={count((r) => r.planStatus === 'MISSED TWICE')} tone={count((r) => r.planStatus === 'MISSED TWICE') ? 'breach' : 'ok'} note="EBITDA more than 5% below plan, last 2 quarters" />
          <Stat label="Watch" value={count((r) => r.severity === 3)} tone="watch" note="One miss, or within 10% of a covenant" />
          <Stat label="Report extraction" value={`${m.accuracy.exact}/${m.accuracy.reports}`} note="Reports with all five figures exact (synthetic check)" />
        </> : Array.from({ length: 4 }, (_, i) => <div key={i} className="ledger p-4"><Skeleton lines={2} /></div>)}
      </div>
      <Ledger title="Holdings" sub="Open a company for its plan history, covenant math and source documents"
        right={<div className="flex gap-1">{['All', 'F2', 'F3', 'F4'].map((f) => <button key={f} onClick={() => setFund(f)} className={`pill ${fund === f ? 'pill-brass' : 'pill-neutral'}`} aria-pressed={fund === f}>{f === 'All' ? 'All funds' : `Fund ${{ F2: 'II', F3: 'III', F4: 'IV' }[f]}`}</button>)}</div>}>
        {!m ? <Skeleton lines={8} /> : (<>
          <div className="scroll-x hidden md:block">
            <table className="tbl min-w-[980px]">
              <thead><tr><th>Company</th><th>Fund</th><th>Covenant</th><th className="num">Net leverage</th><th></th><th className="num">Interest cover</th><th>Plan</th><th className="num">Q3 vs plan</th><th className="num">Q2 vs plan</th><th className="num">Fair value</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.companyId} className="row-link" onClick={() => setCompany(r.companyId)}>
                    <td><button className="font-semibold text-left hover:underline" onClick={(e) => { e.stopPropagation(); setCompany(r.companyId); }}>{r.company}</button><div className="text-xs muted">{r.sector}</div></td>
                    <td className="text-xs">{r.fundName.replace('Growth Buyout ', '')}</td>
                    <td><StatusPill status={r.covenantStatus} /></td>
                    <td className="num" style={r.netLeverage > r.maxLeverage ? { color: 'var(--breach)', fontWeight: 700 } : undefined}>{times(r.netLeverage)} <span className="muted">/ {times(r.maxLeverage)}</span></td>
                    <td><Gauge value={r.netLeverage} limit={r.maxLeverage} kind="max" /></td>
                    <td className="num">{times(r.coverage)} <span className="muted">/ {times(r.minCoverage)}</span></td>
                    <td><StatusPill status={r.planStatus} /></td>
                    <td className="num" style={r.lastVsPlan !== null && r.lastVsPlan < -5 ? { color: 'var(--breach)', fontWeight: 700 } : undefined}>{pct(r.lastVsPlan, 1, true)}</td>
                    <td className="num" style={r.priorVsPlan !== null && r.priorVsPlan < -5 ? { color: 'var(--breach)', fontWeight: 700 } : undefined}>{pct(r.priorVsPlan, 1, true)}</td>
                    <td className="num">{musd(r.fairValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Phones: one block per company so every figure is visible without sideways scrolling. */}
          <ul className="md:hidden">
            {rows.map((r) => (
              <li key={r.companyId}>
                <button onClick={() => setCompany(r.companyId)} className="w-full text-left py-3 border-b block" style={{ borderColor: 'var(--rule)' }}>
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0"><span className="block font-semibold text-sm">{r.company}</span><span className="block text-xs muted">{r.sector} · {r.fundName.replace('Growth Buyout ', '')}</span></span>
                    <span className="mono text-sm shrink-0">{musd(r.fairValue)}</span>
                  </span>
                  <span className="flex flex-wrap gap-1.5 mt-2"><StatusPill status={r.covenantStatus} /><StatusPill status={r.planStatus} /></span>
                  <span className="grid grid-cols-2 gap-x-3 gap-y-1 mt-2 text-xs">
                    <span><span className="muted">Net leverage </span><span className="mono" style={r.netLeverage > r.maxLeverage ? { color: 'var(--breach)', fontWeight: 700 } : undefined}>{times(r.netLeverage)}</span><span className="mono muted"> / {times(r.maxLeverage)}</span></span>
                    <span><span className="muted">Interest cover </span><span className="mono">{times(r.coverage)}</span><span className="mono muted"> / {times(r.minCoverage)}</span></span>
                    <span><span className="muted">Q3 vs plan </span><span className="mono" style={r.lastVsPlan !== null && r.lastVsPlan < -5 ? { color: 'var(--breach)', fontWeight: 700 } : undefined}>{pct(r.lastVsPlan, 1, true)}</span></span>
                    <span><span className="muted">Q2 vs plan </span><span className="mono" style={r.priorVsPlan !== null && r.priorVsPlan < -5 ? { color: 'var(--breach)', fontWeight: 700 } : undefined}>{pct(r.priorVsPlan, 1, true)}</span></span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>)}
        <p className="text-[11px] muted mt-3">Covenant limits come from each company&apos;s term sheet and test figures from its latest quarterly report, both read with AI_EXTRACT. Plan comes from the COMPANY_KPIS_QUARTERLY table.</p>
      </Ledger>
      {company && <CompanyDrawer id={company} onClose={() => setCompany(null)} />}
    </div>
  );
}
