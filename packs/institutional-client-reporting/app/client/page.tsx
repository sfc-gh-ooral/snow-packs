'use client';

// Client view: what one client sees, read as that client's ICR_CLIENT_Cxx role. The row access
// policy on the CLIENT views returns only its rows; the ribbon shows how many clients are visible.
import { ArrowDownUp, MessageSquareText, Send } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { data } from '@/lib/client';
import type { AskAnswer, ClientId, ClientReport, Mandate } from '@/lib/icr-data';
import { QUESTIONS } from '@/lib/questions';
import { useClient } from '@/components/ClientContext';
import { Reasoning } from '@/components/Reasoning';
import { useAsync } from '@/components/useAsync';
import { BENCH, ErrorBox, Kpi, PORT, PageHeader, RowAccessRibbon, Section, Skeleton, SourceTag, StackedRows, Stat, musd, pct, ppt, tone, usd, usd2, wpct } from '@/components/ui';

const TT = { background: 'var(--surface)', border: '1px solid var(--border)', fontSize: 12, color: 'var(--ink)' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const cell = (v: unknown) => (typeof v === 'number' ? (Math.abs(v) < 2 && v !== 0 && !Number.isInteger(v) ? v.toFixed(4) : v.toLocaleString('en-US')) : String(v ?? ''));

export default function ClientPage() {
  const { client } = useClient();
  const { data: r, error } = useAsync(() => data.client(client), [client]);
  return (
    <>
      <PageHeader eyebrow={r ? `${r.clientName} · performance through ${r.asOf}` : 'Client view'} title="Client report"
        sub="Performance, attribution, holdings, transactions and fees exactly as this client sees them in the portal and in its share."
        powered={['Row Access Policy: OPS.CLIENT_ROWS', 'Secure views (CLIENT schema)', 'Cortex Analyst']}>
        <SourceTag p={r?.provenance} />
      </PageHeader>
      {error ? <ErrorBox error={error} /> : !r ? <div className="grid gap-4"><Skeleton h={44} /><Skeleton h={98} /><Skeleton h={300} /></div> : <Report key={client} r={r} />}
    </>
  );
}

function Report({ r }: { r: ClientReport }) {
  const [mid, setMid] = useState(r.mandates[0]?.mandateId);
  const m = r.mandates.find((x) => x.mandateId === mid) ?? r.mandates[0];
  if (!m) return <ErrorBox error="This role sees no mandates." />;
  const per = (k: string) => m.periods.find((p) => p.period === k)!;
  const q = per('QTD'), y = per('YTD'), mo = per('1M');
  return (
    <div className="grid gap-5">
      <RowAccessRibbon role={r.role} visible={r.clientsVisible} name={r.clientName} />
      {r.mandates.length > 1 && (
        <div className="seg self-start" role="radiogroup" aria-label="Mandate">
          {r.mandates.map((x) => <button key={x.mandateId} role="radio" aria-checked={x.mandateId === m.mandateId} onClick={() => setMid(x.mandateId)}>{x.mandateName.replace(/^\S+\s/, '')}</button>)}
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi label="Market value, 30 Sep" value={musd(m.mvUsd)} note={`${m.strategy} · since ${m.inception.slice(0, 4)}`} color="var(--brass)" />
        <Kpi label="Q3 2026 return" value={pct(q.port)} note={<>Benchmark <span style={{ color: BENCH }}>{pct(q.bench)}</span> · Sep {pct(mo.port)}</>} color={PORT} />
        <Kpi label="Q3 excess return" value={ppt(q.port - q.bench)} note={m.benchmark} color={tone(q.port - q.bench)} />
        <Kpi label="Year to date" value={pct(y.port)} note={<>Benchmark {pct(y.bench)} · excess {ppt(y.port - y.bench)}</>} />
      </div>
      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-5">
        <Growth m={m} />
        <Monthly m={m} />
      </div>
      <Attribution m={m} excess={q.port - q.bench} />
      <Holdings m={m} />
      <div className="grid lg:grid-cols-[1.3fr_1fr] gap-5">
        <Transactions m={m} />
        <Fees m={m} />
      </div>
      <Ask clientId={r.clientId} />
    </div>
  );
}

function Growth({ m }: { m: Mandate }) {
  const pts = m.growth.filter((_, i) => i % 3 === 0 || i === m.growth.length - 1);
  const ticks = pts.filter((p, i) => i === 0 || p.date.slice(5, 7) !== pts[i - 1].date.slice(5, 7)).slice(1).map((p) => p.date);
  return (
    <Section title="Growth of 100 in 2026" right={<span className="text-xs muted">Daily, time-weighted</span>}>
      <div className="h-[250px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={pts} margin={{ left: 0, right: 10, top: 6 }}>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--muted)' }} ticks={ticks} tickFormatter={(d) => MONTHS[+d.slice(5, 7) - 1]} />
            <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} width={40} domain={['auto', 'auto']} />
            <Tooltip contentStyle={TT} formatter={(v, n) => [Number(v).toFixed(2), n === 'port' ? 'Portfolio' : 'Benchmark']} />
            <Legend formatter={(v) => (v === 'port' ? 'Portfolio' : 'Benchmark')} wrapperStyle={{ fontSize: 12 }} />
            <ReferenceLine x="2026-07-01" stroke="var(--border)" strokeDasharray="3 3" />
            <Line dataKey="port" stroke={PORT} strokeWidth={2.2} dot={false} />
            <Line dataKey="bench" stroke={BENCH} strokeWidth={1.8} strokeDasharray="5 3" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Section>
  );
}

function Monthly({ m }: { m: Mandate }) {
  const rows = m.monthly.map((x) => ({ month: MONTHS[+x.month.slice(5, 7) - 1], excess: +((x.port - x.bench) * 100).toFixed(2) }));
  return (
    <Section title="Monthly excess return" right={<span className="text-xs muted">percentage points</span>}>
      <div className="h-[250px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ left: 0, right: 6, top: 6 }}>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--muted)' }} />
            <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} width={40} />
            <Tooltip contentStyle={TT} formatter={(v) => [`${Number(v) > 0 ? '+' : ''}${v} pp`, 'Excess']} />
            <ReferenceLine y={0} stroke="var(--ink-2)" />
            <Bar dataKey="excess" radius={[2, 2, 0, 0]}>{rows.map((x) => <Cell key={x.month} fill={x.excess >= 0 ? 'var(--teal)' : 'var(--danger)'} />)}</Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Section>
  );
}

function Attribution({ m, excess }: { m: Mandate; excess: number }) {
  const sectors = m.sectors.map((x) => ({ sector: x.sector, allocation: +(x.allocation * 100).toFixed(3), selection: +(x.selection * 100).toFixed(3) }));
  const sorted = [...m.contributions].sort((a, b) => b.active - a.active);
  const top = [...sorted.slice(0, 5), ...sorted.slice(-3).filter((x) => x.active < 0)];
  const totalActive = m.contributions.reduce((a, x) => a + x.active, 0);
  const lead = sorted[0];
  const share = lead && totalActive > 0 ? lead.active / totalActive : 0;
  return (
    <Section title="Q3 attribution" right={<span className="text-xs muted">Brinson-Fachler by sector, daily effects summed · ATTRIBUTION_DAILY</span>}>
      {share >= 0.8 && (
        <div className="card p-3 mb-4 text-sm" style={{ borderLeft: '3px solid var(--brass)', background: 'var(--brass-soft)' }}>
          <b>Concentrated result:</b> {lead.securityName} contributed {ppt(lead.active)} of the {ppt(totalActive)} active return ({Math.round(share * 100)}%).
          Without it the mandate would have been close to its benchmark.
        </div>
      )}
      <div className="grid lg:grid-cols-2 gap-5">
        <div>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sectors} layout="vertical" margin={{ left: 8, right: 10 }} stackOffset="sign">
                <CartesianGrid stroke="var(--border)" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: 'var(--muted)' }} tickFormatter={(v) => `${v}`} />
                <YAxis type="category" dataKey="sector" tick={{ fontSize: 11, fill: 'var(--ink-2)' }} width={92} />
                <Tooltip contentStyle={TT} formatter={(v, n) => [`${Number(v) > 0 ? '+' : ''}${Number(v).toFixed(2)} pp`, n === 'allocation' ? 'Allocation' : 'Selection']} />
                <Legend formatter={(v) => (v === 'allocation' ? 'Allocation' : 'Selection')} wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine x={0} stroke="var(--ink-2)" />
                <Bar dataKey="allocation" stackId="a" fill="var(--teal)" />
                <Bar dataKey="selection" stackId="a" fill="var(--oxblood)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs muted mt-1">Effects sum to {ppt(m.sectors.reduce((a, x) => a + x.allocation + x.selection, 0))}; geometric excess is {ppt(excess)}. The gap is the linking residual of this simplified method.</p>
        </div>
        <div className="scroll-x hidden md:block">
          <table className="tbl">
            <thead><tr><th>Position</th><th className="num">Avg weight</th><th className="num">Bench</th><th className="num">Q3 return</th><th className="num">Active</th></tr></thead>
            <tbody>{top.map((c) => (
              <tr key={c.securityName}>
                <td><div className="font-medium">{c.securityName}</div><div className="text-xs muted">{c.sector}</div></td>
                <td className="num">{wpct(c.portWeight)}</td><td className="num muted">{wpct(c.benchWeight)}</td>
                <td className="num">{pct(c.ret, 1)}</td>
                <td className="num font-semibold" style={{ color: tone(c.active) }}>{ppt(c.active)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <ul className="grid gap-2 md:hidden" aria-label="Largest active contributions">{top.map((c) => (
          <li key={c.securityName} className="rounded p-3" style={{ background: 'var(--surface-2)' }}>
            <div className="flex items-baseline justify-between gap-3"><span className="font-medium min-w-0">{c.securityName}</span>
              <span className="tabular font-semibold shrink-0" style={{ color: tone(c.active) }}>{ppt(c.active)}</span></div>
            <div className="text-xs muted mb-2">{c.sector}</div>
            <div className="grid grid-cols-3 gap-2"><Stat label="Avg weight">{wpct(c.portWeight)}</Stat><Stat label="Bench">{wpct(c.benchWeight)}</Stat><Stat label="Q3 return">{pct(c.ret, 1)}</Stat></div>
          </li>
        ))}</ul>
      </div>
    </Section>
  );
}

function Holdings({ m }: { m: Mandate }) {
  const sectors = useMemo(() => ['All', ...Array.from(new Set(m.holdings.map((h) => h.sector))).sort()], [m.holdings]);
  const [sector, setSector] = useState('All');
  const [sort, setSort] = useState<'mv' | 'active' | 'name'>('mv');
  const rows = useMemo(() => {
    const r = m.holdings.filter((h) => sector === 'All' || h.sector === sector);
    return r.sort((a, b) => (sort === 'name' ? a.securityName.localeCompare(b.securityName) : sort === 'active' ? (b.portWeight - b.benchWeight) - (a.portWeight - a.benchWeight) : b.mvUsd - a.mvUsd));
  }, [m.holdings, sector, sort]);
  return (
    <Section title={`Holdings at 30 September (${m.holdings.length})`} right={
      <div className="flex flex-wrap gap-2 items-center">
        <label className="text-xs muted flex items-center gap-1.5">Sector
          <select value={sector} onChange={(e) => setSector(e.target.value)} className="text-[13px] rounded px-1.5 py-1" style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--ink)' }}>
            {sectors.map((s) => <option key={s}>{s}</option>)}
          </select></label>
        <div className="seg" role="radiogroup" aria-label="Sort holdings">
          {(['mv', 'active', 'name'] as const).map((k) => <button key={k} role="radio" aria-checked={sort === k} onClick={() => setSort(k)}>{k === 'mv' ? 'Value' : k === 'active' ? 'Active weight' : 'Name'}</button>)}
        </div>
      </div>}>
      <div className="scroll-x max-h-[420px] overflow-y-auto hidden md:block">
        <table className="tbl min-w-[720px]">
          <thead className="sticky top-0" style={{ background: 'var(--surface)' }}><tr><th>Security</th><th>Sector</th><th className="num">Quantity</th><th className="num">Price</th><th className="num">Market value</th><th className="num">Weight</th><th className="num">Bench</th><th className="num"><span className="inline-flex items-center gap-1">Active<ArrowDownUp className="w-3 h-3 opacity-50" aria-hidden /></span></th></tr></thead>
          <tbody>{rows.map((h) => (
            <tr key={h.securityName}>
              <td className="font-medium">{h.securityName}</td><td className="text-2">{h.sector}</td>
              <td className="num mono text-xs">{Math.round(h.quantity).toLocaleString('en-US')}</td><td className="num mono text-xs">{h.price.toFixed(2)}</td>
              <td className="num">{usd(h.mvUsd)}</td><td className="num">{wpct(h.portWeight, 2)}</td><td className="num muted">{wpct(h.benchWeight, 2)}</td>
              <td className="num" style={{ color: tone(h.portWeight - h.benchWeight) }}>{ppt(h.portWeight - h.benchWeight)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <ul className="grid gap-2 max-h-[480px] overflow-y-auto md:hidden" aria-label="Holdings" tabIndex={0}>{rows.map((h) => (
        <li key={h.securityName} className="rounded p-3" style={{ background: 'var(--surface-2)' }}>
          <div className="flex items-baseline justify-between gap-3"><span className="font-medium min-w-0">{h.securityName}</span><span className="tabular shrink-0">{usd(h.mvUsd)}</span></div>
          <div className="text-xs muted mb-2">{h.sector} · {Math.round(h.quantity).toLocaleString('en-US')} at {h.price.toFixed(2)}</div>
          <div className="grid grid-cols-3 gap-2"><Stat label="Weight">{wpct(h.portWeight, 2)}</Stat><Stat label="Bench">{wpct(h.benchWeight, 2)}</Stat>
            <Stat label="Active" color={tone(h.portWeight - h.benchWeight)}>{ppt(h.portWeight - h.benchWeight)}</Stat></div>
        </li>
      ))}</ul>
    </Section>
  );
}

function Transactions({ m }: { m: Mandate }) {
  const rows = m.transactions.slice(0, 14);
  return (
    <Section title="Transactions" right={<span className="text-xs muted">{m.transactions.length} trades in 2026 · latest first</span>}>
      {m.flows.length > 0 && <div className="flex flex-wrap gap-1.5 mb-3">{m.flows.map((f) => <span key={f.date} className="pill pill-brass">{f.date}: {f.type} {musd(Math.abs(f.amountUsd))}</span>)}</div>}
      <div className="scroll-x max-h-[360px] overflow-y-auto hidden md:block">
        <table className="tbl min-w-[560px]">
          <thead><tr><th>Date</th><th>Security</th><th>Side</th><th className="num">Amount</th><th>Reason</th></tr></thead>
          <tbody>{rows.map((t) => (
            <tr key={t.id}><td className="mono text-xs">{t.date}</td><td>{t.securityName}</td>
              <td><span className={`pill ${t.side === 'Buy' ? 'pill-teal' : 'pill-ox'}`}>{t.side}</span></td>
              <td className="num">{usd(t.amountUsd)}</td><td className="text-xs text-2">{t.reason}</td></tr>
          ))}</tbody>
        </table>
      </div>
      <ul className="grid gap-2 max-h-[420px] overflow-y-auto md:hidden" aria-label="Transactions" tabIndex={0}>{rows.map((t) => (
        <li key={t.id} className="rounded p-3" style={{ background: 'var(--surface-2)' }}>
          <div className="flex items-baseline justify-between gap-3"><span className="font-medium min-w-0">{t.securityName}</span><span className="tabular shrink-0">{usd(t.amountUsd)}</span></div>
          <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-2"><span className="mono">{t.date}</span>
            <span className={`pill ${t.side === 'Buy' ? 'pill-teal' : 'pill-ox'}`}>{t.side}</span><span>{t.reason}</span></div>
        </li>
      ))}</ul>
    </Section>
  );
}

function Fees({ m }: { m: Mandate }) {
  return (
    <Section title="Management fees" right={<span className="text-xs muted">Schedule {m.invoices[0]?.schedule}</span>}>
      <div className="scroll-x hidden md:block">
        <table className="tbl">
          <thead><tr><th>Quarter</th><th>Invoice</th><th className="num">AUM basis</th><th className="num">Billed</th></tr></thead>
          <tbody>{m.invoices.map((i) => (
            <tr key={i.invoiceId}><td>{i.quarter}</td><td className="mono text-xs">{i.invoiceId}</td><td className="num">{musd(i.aumUsd)}</td><td className="num" style={{ color: 'var(--brass)' }}>{usd2(i.billedUsd)}</td></tr>
          ))}</tbody>
        </table>
      </div>
      <ul className="grid gap-2 md:hidden">{m.invoices.map((i) => (
        <li key={i.invoiceId} className="rounded p-3" style={{ background: 'var(--surface-2)' }}>
          <div className="flex items-baseline justify-between gap-3"><span className="font-medium">{i.quarter}</span><span className="tabular" style={{ color: 'var(--brass)' }}>{usd2(i.billedUsd)}</span></div>
          <div className="text-xs muted mt-0.5"><span className="mono">{i.invoiceId}</span> · AUM basis {musd(i.aumUsd)}</div>
        </li>
      ))}</ul>
      <p className="text-xs muted mt-2">Billed amounts as invoiced. The firm checks each one against the tiered schedule on the Firm view.</p>
    </Section>
  );
}

function Ask({ clientId }: { clientId: ClientId }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [ans, setAns] = useState<AskAnswer | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const run = async (question: string) => {
    setQ(question); setBusy(true); setAns(null); setErr(null);
    try { setAns(await data.ask(clientId, question)); } catch (e) { setErr(String((e as Error).message)); } finally { setBusy(false); }
  };
  return (
    <Section title="Ask about this client's reporting" right={<span className="pill pill-line"><MessageSquareText className="w-3 h-3" aria-hidden />Cortex Agent + Cortex Analyst as {`ICR_CLIENT_${clientId}`}</span>}>
      <div className="flex flex-wrap gap-2 mb-3">
        {QUESTIONS.map((x) => <button key={x} className="btn !text-xs !font-medium" disabled={busy} onClick={() => run(x)}>{x}</button>)}
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) run(q.trim()); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={400} placeholder="Ask a question about returns, holdings or fees"
          className="flex-1 min-w-0 rounded px-3 py-2 text-sm" style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--ink)' }} aria-label="Question" />
        <button className="btn btn-primary" disabled={busy || !q.trim()}><Send className="w-4 h-4" aria-hidden />Ask</button>
      </form>
      <div className="mt-4">
        {busy && <Reasoning kind="ask" client={clientId} />}
        {err && <ErrorBox error={err} />}
        {ans && (
          <div className="card p-4 fade-up">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2"><span className="text-sm font-semibold">{ans.question}</span><SourceTag p={ans.provenance} ai /></div>
            <p className="text-[15px] leading-relaxed whitespace-pre-wrap" style={{ overflowWrap: 'anywhere' }}>{ans.text.replace(/\*\*/g, '')}</p>
            {ans.table && ans.table.rows.length > 0 && (
              <>
              <div className="scroll-x mt-3 hidden md:block"><table className="tbl">
                <thead><tr>{ans.table.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                <tbody>{ans.table.rows.map((row, i) => <tr key={i}>{row.map((v, j) => <td key={j} className={typeof v === 'number' ? 'num' : ''}>{cell(v)}</td>)}</tr>)}</tbody>
              </table></div>
              <div className="mt-3 md:hidden"><StackedRows columns={ans.table.columns} rows={ans.table.rows} fmt={cell} /></div>
              </>
            )}
            {ans.sql && <details className="mt-3"><summary className="text-xs muted cursor-pointer">SQL generated by Cortex Analyst</summary><pre className="text-xs mono mt-2 p-3 rounded overflow-x-auto" style={{ background: 'var(--surface-2)' }}>{ans.sql}</pre></details>}
          </div>
        )}
      </div>
    </Section>
  );
}
