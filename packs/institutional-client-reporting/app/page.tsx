'use client';

// Firm view: every mandate against its benchmark, guideline breaches, fee checks and the
// quarter-end report pipeline. Reads REPORTING (dynamic tables and views) as ICR_FIRM_ROLE.
import { AlertOctagon, ArrowDownUp, Clock, Receipt } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { data } from '@/lib/client';
import type { Firm, MandateRow } from '@/lib/icr-data';
import { useClient } from '@/components/ClientContext';
import { useAsync } from '@/components/useAsync';
import { Drawer, ErrorBox, Kpi, PageHeader, Section, Skeleton, SourceTag, Stat, musd, pct, ppt, tone, usd2 } from '@/components/ui';

const STAGES = ['Draft', 'In review', 'Approved', 'Delivered'];
type SortKey = 'client' | 'mv' | 'qtd' | 'excess' | 'ytdx';

export default function FirmPage() {
  const { data: f, error } = useAsync(() => data.firm(), []);
  const [open, setOpen] = useState<MandateRow | null>(null);
  return (
    <>
      <PageHeader eyebrow={f ? `${f.firm} · ${f.quarter}` : 'Firm view'} title="Quarter-end reporting desk"
        sub="Every institutional mandate against its benchmark, the guideline and fee checks to clear, and where each client's report sits before it goes out."
        powered={['Dynamic Tables: RETURNS_DAILY, ATTRIBUTION_DAILY', 'Views over the books of record']}>
        <SourceTag p={f?.provenance} />
      </PageHeader>
      {error ? <ErrorBox error={error} /> : !f ? <Loading /> : <Body f={f} onOpen={setOpen} />}
      {f && open && <MandateDrawer f={f} m={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function Loading() {
  return <div className="grid gap-4"><div className="grid grid-cols-2 lg:grid-cols-5 gap-3">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} h={98} />)}</div><Skeleton h={320} /></div>;
}

function Body({ f, onOpen }: { f: Firm; onOpen: (m: MandateRow) => void }) {
  const aum = f.mandates.reduce((a, m) => a + m.mvUsd, 0);
  const ahead = f.mandates.filter((m) => m.qtdPort > m.qtdBench).length;
  const breaches = f.limits.filter((l) => l.isBreach);
  const feeEx = f.fees.filter((x) => x.isException);
  const overdue = f.reports.filter((r) => r.stage !== 'Delivered' && r.stage !== 'Approved' && r.daysInStage > r.slaDays);
  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Kpi label="Assets under management" value={musd(aum)} note={`${f.mandates.length} mandates · ${f.clients.length} clients`} color="var(--brass)" />
        <Kpi label={`Ahead of benchmark (${f.quarter.split(' ')[0]})`} value={`${ahead} of ${f.mandates.length}`} note="Portfolio vs benchmark, quarter to date" />
        <Kpi label="Guideline breaches" value={String(breaches.length)} note={breaches[0] ? `${breaches[0].mandateId}: ${breaches[0].subject} ${breaches[0].actualPct.toFixed(1)}% vs ${breaches[0].maxPct}%` : 'All mandates within limits'} color={breaches.length ? 'var(--danger)' : undefined} />
        <Kpi label="Fee exceptions" value={String(feeEx.length)} note={feeEx[0] ? `${feeEx[0].invoiceId}: ${usd2(feeEx[0].differenceUsd)} over` : 'Every invoice matches its schedule'} color={feeEx.length ? 'var(--danger)' : undefined} />
        <Kpi label="Reports past SLA" value={String(overdue.length)} note={overdue[0] ? `${overdue[0].clientName.split(' ')[0]}: ${overdue[0].daysInStage} days ${overdue[0].stage.toLowerCase()}` : 'On schedule'} color={overdue.length ? 'var(--danger)' : undefined} />
      </div>
      <MandateTable f={f} onOpen={onOpen} />
      <div className="grid lg:grid-cols-[1.25fr_1fr] gap-5">
        <Exceptions f={f} onOpen={onOpen} />
        <Section title="Firm AUM, month-end" right={<span className="text-xs muted">USD millions, includes client flows</span>}>
          <div className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={f.aumByMonth.map((x) => ({ month: x.month.slice(5), aum: +(x.aumUsd / 1e6).toFixed(1) }))} margin={{ left: 4, right: 8, top: 6 }}>
                <defs><linearGradient id="aum" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--brass)" stopOpacity={0.35} /><stop offset="100%" stopColor="var(--brass)" stopOpacity={0.02} /></linearGradient></defs>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--muted)' }} tickFormatter={(m) => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep'][+m - 1]} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} width={52} domain={['dataMin - 100', 'dataMax + 50']} tickFormatter={(v) => `$${Math.round(v).toLocaleString()}`} />
                <Tooltip formatter={(v) => [`$${Number(v).toLocaleString()}M`, 'AUM']} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', fontSize: 12 }} />
                <Area dataKey="aum" stroke="var(--brass)" strokeWidth={2} fill="url(#aum)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Section>
      </div>
      <Pipeline f={f} />
    </div>
  );
}

type Sort = { k: SortKey; desc: boolean };
function SortHead({ k, children, num = true, sort, onSort }: { k: SortKey; children: React.ReactNode; num?: boolean; sort: Sort; onSort: (f: (s: Sort) => Sort) => void }) {
  return (
    <th className={num ? 'num' : ''} aria-sort={sort.k === k ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
      <button className="inline-flex items-center gap-1" onClick={() => onSort((s) => ({ k, desc: s.k === k ? !s.desc : k !== 'client' }))}>{children}<ArrowDownUp className="w-3 h-3 opacity-50" aria-hidden /></button>
    </th>
  );
}

function MandateTable({ f, onOpen }: { f: Firm; onOpen: (m: MandateRow) => void }) {
  const [sort, setSort] = useState<{ k: SortKey; desc: boolean }>({ k: 'client', desc: false });
  const rows = useMemo(() => {
    const v = (m: MandateRow) => ({ client: m.mandateId, mv: m.mvUsd, qtd: m.qtdPort, excess: m.qtdPort - m.qtdBench, ytdx: m.ytdPort - m.ytdBench }[sort.k]);
    return [...f.mandates].sort((a, b) => { const x = v(a), y = v(b); const c = typeof x === 'string' ? x.localeCompare(String(y)) : Number(x) - Number(y); return sort.desc ? -c : c; });
  }, [f.mandates, sort]);
  return (
    <Section title="Mandates" right={<span className="text-xs muted">Performance through {f.perfEnd}. Select a row for checks.</span>}>
      <div className="scroll-x hidden md:block">
        <table className="tbl min-w-[860px]">
          <thead><tr>
            <SortHead k="client" num={false} sort={sort} onSort={setSort}>Client · mandate</SortHead><th>Benchmark</th><SortHead k="mv" sort={sort} onSort={setSort}>Market value</SortHead>
            <SortHead k="qtd" sort={sort} onSort={setSort}>Q3 return</SortHead><th className="num">Benchmark</th><SortHead k="excess" sort={sort} onSort={setSort}>Excess</SortHead><SortHead k="ytdx" sort={sort} onSort={setSort}>YTD excess</SortHead><th>Checks</th>
          </tr></thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.mandateId} className="clickable" tabIndex={0} aria-label={`${m.mandateName}: open checks`} onClick={() => onOpen(m)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(m); } }}>
                <td><div className="font-semibold">{m.mandateName}</div><div className="text-xs muted">{m.mandateId} · {m.clientName} · {m.clientType}</div></td>
                <td className="text-xs text-2">{m.benchmark}</td>
                <td className="num">{musd(m.mvUsd)}</td>
                <td className="num" style={{ color: 'var(--oxblood)' }}>{pct(m.qtdPort)}</td>
                <td className="num" style={{ color: 'var(--teal)' }}>{pct(m.qtdBench)}</td>
                <td className="num font-semibold" style={{ color: tone(m.qtdPort - m.qtdBench) }}>{ppt(m.qtdPort - m.qtdBench)}</td>
                <td className="num" style={{ color: tone(m.ytdPort - m.ytdBench) }}>{ppt(m.ytdPort - m.ytdBench)}</td>
                <td><div className="flex flex-wrap gap-1">
                  {m.breaches > 0 && <span className="pill pill-danger"><AlertOctagon className="w-3 h-3" aria-hidden />Limit breach</span>}
                  {m.feeExceptions > 0 && <span className="pill pill-danger"><Receipt className="w-3 h-3" aria-hidden />Fee exception</span>}
                  {!m.breaches && !m.feeExceptions && <span className="pill pill-teal">Clear</span>}
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="md:hidden">
        <label className="text-xs muted flex items-center gap-1.5 mb-2">Sort by
          <select value={`${sort.k}:${sort.desc}`} onChange={(e) => { const [k, d] = e.target.value.split(':'); setSort({ k: k as SortKey, desc: d === 'true' }); }}
            className="text-[13px] rounded px-1.5 py-1" style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--ink)' }}>
            <option value="client:false">Mandate</option><option value="mv:true">Market value</option><option value="qtd:true">Q3 return</option>
            <option value="excess:true">Excess</option><option value="ytdx:true">YTD excess</option>
          </select></label>
        <ul className="grid gap-2">{rows.map((m) => (
          <li key={m.mandateId}><button className="w-full text-left rounded p-3 grid gap-2" style={{ background: 'var(--surface-2)' }} onClick={() => onOpen(m)}>
            <span><span className="block font-semibold">{m.mandateName}</span><span className="block text-xs muted">{m.mandateId} · {m.clientName}</span></span>
            <span className="grid grid-cols-3 gap-2">
              <Stat label="Value">{musd(m.mvUsd)}</Stat>
              <Stat label="Q3" color="var(--oxblood)">{pct(m.qtdPort)}</Stat>
              <Stat label="Bench" color="var(--teal)">{pct(m.qtdBench)}</Stat>
              <Stat label="Excess" color={tone(m.qtdPort - m.qtdBench)}>{ppt(m.qtdPort - m.qtdBench)}</Stat>
              <Stat label="YTD excess" color={tone(m.ytdPort - m.ytdBench)}>{ppt(m.ytdPort - m.ytdBench)}</Stat>
              <span className="flex flex-wrap gap-1 items-end">
                {m.breaches > 0 && <span className="pill pill-danger">Breach</span>}
                {m.feeExceptions > 0 && <span className="pill pill-danger">Fee</span>}
                {!m.breaches && !m.feeExceptions && <span className="pill pill-teal">Clear</span>}
              </span>
            </span>
          </button></li>
        ))}</ul>
      </div>
    </Section>
  );
}

function Exceptions({ f, onOpen }: { f: Firm; onOpen: (m: MandateRow) => void }) {
  const byId = (id: string) => f.mandates.find((m) => m.mandateId === id)!;
  const breaches = f.limits.filter((l) => l.isBreach);
  const feeEx = f.fees.filter((x) => x.isException);
  const overdue = f.reports.filter((r) => r.stage !== 'Delivered' && r.stage !== 'Approved' && r.daysInStage > r.slaDays);
  return (
    <Section title="To clear before reports go out">
      <ul className="grid gap-2.5">
        {breaches.map((l) => {
          const m = byId(l.mandateId);
          return (
            <li key={l.mandateId + l.subject}><button className="w-full text-left card p-3 flex gap-3 items-start" onClick={() => onOpen(m)} style={{ borderLeft: '3px solid var(--danger)' }}>
              <AlertOctagon className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--danger)' }} aria-hidden />
              <span className="min-w-0"><b>{m.mandateName}</b>: {l.subject} is {l.actualPct.toFixed(2)}% of the portfolio against a {l.maxPct.toFixed(0)}% limit,
                while the mandate is {ppt(m.qtdPort - m.qtdBench)} ahead of its benchmark this quarter.</span>
            </button></li>
          );
        })}
        {feeEx.map((x) => {
          const m = byId(x.mandateId);
          return (
            <li key={x.invoiceId}><button className="w-full text-left card p-3 flex gap-3 items-start" onClick={() => onOpen(m)} style={{ borderLeft: '3px solid var(--danger)' }}>
              <Receipt className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--danger)' }} aria-hidden />
              <span className="min-w-0"><b>{x.invoiceId}</b> ({m.clientName}): billed {usd2(x.billedUsd)}, schedule says {usd2(x.expectedUsd)}.
                The invoice used breakpoints {x.breaksApplied} ($M); the contract has {x.breaksContract}.</span>
            </button></li>
          );
        })}
        {overdue.map((r) => (
          <li key={r.clientId}><Link href={`/letter/?c=${r.clientId}`} className="card p-3 flex gap-3 items-start no-underline" style={{ borderLeft: '3px solid var(--brass)' }}>
            <Clock className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--brass)' }} aria-hidden />
            <span className="min-w-0"><b>{r.clientName}</b>: {r.quarter} report {r.stage.toLowerCase()} for {r.daysInStage} days (SLA {r.slaDays}), waiting on {r.waitingOn?.toLowerCase()}.</span>
          </Link></li>
        ))}
      </ul>
    </Section>
  );
}

function Pipeline({ f }: { f: Firm }) {
  return (
    <Section title={`${f.quarter} report pipeline`} right={<span className="text-xs muted">OPS.REPORT_STATUS · as of {f.asOf}</span>}>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {STAGES.map((s) => {
          const items = f.reports.filter((r) => r.stage === s);
          return (
            <div key={s} className="rounded p-3" style={{ background: 'var(--surface-2)' }}>
              <div className="flex items-center justify-between mb-2"><span className="eyebrow">{s}</span><span className="text-xs muted tabular">{items.length}</span></div>
              <div className="grid gap-2">
                {items.map((r) => {
                  const late = s !== 'Delivered' && s !== 'Approved' && r.daysInStage > r.slaDays;
                  return (
                    <Link key={r.clientId} href={`/letter/?c=${r.clientId}`} className="card p-2.5 no-underline block" style={late ? { borderColor: 'var(--danger)' } : undefined}>
                      <div className="text-[13px] font-semibold leading-snug">{r.clientName}</div>
                      <div className="text-xs muted mt-0.5">{r.ownerTeam}</div>
                      <div className="text-xs mt-1 flex flex-wrap gap-1 items-center">
                        <span className={`pill ${late ? 'pill-danger' : 'pill-line'}`}>{r.daysInStage === 0 ? 'today' : r.daysInStage === 1 ? '1 day' : `${r.daysInStage} days`}{late ? ` · SLA ${r.slaDays}` : ''}</span>
                        {r.waitingOn && <span className="text-2">{r.waitingOn}</span>}
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function MandateDrawer({ f, m, onClose }: { f: Firm; m: MandateRow; onClose: () => void }) {
  const { setClient } = useClient();
  const limits = f.limits.filter((l) => l.mandateId === m.mandateId);
  const fees = f.fees.filter((x) => x.mandateId === m.mandateId).sort((a, b) => a.quarter.localeCompare(b.quarter));
  return (
    <Drawer open onClose={onClose} title={m.mandateName}>
      <p className="text-sm text-2 mb-4">{m.clientName} · {m.strategy} · benchmark {m.benchmark}</p>
      <div className="grid grid-cols-2 gap-3 mb-5">
        <Kpi label="Q3 return" value={pct(m.qtdPort)} note={`Benchmark ${pct(m.qtdBench)}`} color="var(--oxblood)" />
        <Kpi label="Q3 excess" value={ppt(m.qtdPort - m.qtdBench)} note={`YTD ${ppt(m.ytdPort - m.ytdBench)}`} color={tone(m.qtdPort - m.qtdBench)} />
      </div>
      <h3 className="eyebrow mb-2">Guideline checks at {f.perfEnd}</h3>
      <div className="scroll-x card mb-5 hidden md:block"><table className="tbl">
        <thead><tr><th>Limit</th><th>On</th><th className="num">Max</th><th className="num">Actual</th><th>Status</th></tr></thead>
        <tbody>{limits.map((l) => (
          <tr key={l.subject}><td>{l.limitType}</td><td>{l.subject}</td><td className="num">{l.maxPct.toFixed(0)}%</td>
            <td className="num font-semibold" style={{ color: l.isBreach ? 'var(--danger)' : undefined }}>{l.actualPct.toFixed(2)}%</td>
            <td>{l.isBreach ? <span className="pill pill-danger">Breach</span> : <span className="pill pill-teal">Within</span>}</td></tr>
        ))}</tbody>
      </table></div>
      <ul className="grid gap-2 mb-5 md:hidden">{limits.map((l) => (
        <li key={l.subject} className="card p-3 flex items-center justify-between gap-3">
          <span className="min-w-0"><span className="block text-sm font-medium">{l.subject}</span><span className="block text-xs muted">{l.limitType} · max {l.maxPct.toFixed(0)}%</span></span>
          <span className="shrink-0 text-right"><span className="block tabular font-semibold" style={{ color: l.isBreach ? 'var(--danger)' : undefined }}>{l.actualPct.toFixed(2)}%</span>
            {l.isBreach ? <span className="pill pill-danger">Breach</span> : <span className="pill pill-teal">Within</span>}</span>
        </li>
      ))}</ul>
      <h3 className="eyebrow mb-2">Fee invoices vs schedule {fees[0]?.schedule}</h3>
      <div className="scroll-x card mb-5 hidden md:block"><table className="tbl">
        <thead><tr><th>Quarter</th><th className="num">AUM basis</th><th>Breakpoints</th><th className="num">Billed</th><th className="num">Expected</th></tr></thead>
        <tbody>{fees.map((x) => (
          <tr key={x.invoiceId}><td>{x.quarter}</td><td className="num">{musd(x.aumUsd)}</td>
            <td className="text-xs">{x.breaksApplied}{x.isException && <div style={{ color: 'var(--danger)' }}>contract {x.breaksContract}</div>}</td>
            <td className="num" style={{ color: x.isException ? 'var(--danger)' : undefined }}>{usd2(x.billedUsd)}</td><td className="num">{usd2(x.expectedUsd)}</td></tr>
        ))}</tbody>
      </table></div>
      <ul className="grid gap-2 mb-5 md:hidden">{fees.map((x) => (
        <li key={x.invoiceId} className="card p-3">
          <div className="text-sm font-medium mb-2">{x.quarter} <span className="text-xs muted font-normal">· AUM basis {musd(x.aumUsd)}</span></div>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Billed" color={x.isException ? 'var(--danger)' : undefined}>{usd2(x.billedUsd)}</Stat><Stat label="Expected">{usd2(x.expectedUsd)}</Stat>
          </div>
          <div className="text-xs text-2 mt-2">Breakpoints {x.breaksApplied}{x.isException && <span style={{ color: 'var(--danger)' }}> · contract {x.breaksContract}</span>}</div>
        </li>
      ))}</ul>
      <div className="flex flex-wrap gap-2">
        <Link href={`/client/?c=${m.clientId}`} onClick={() => setClient(m.clientId)} className="btn btn-primary no-underline">Open client view</Link>
        <Link href={`/letter/?c=${m.clientId}`} onClick={() => setClient(m.clientId)} className="btn no-underline">Quarterly letter</Link>
      </div>
    </Drawer>
  );
}
