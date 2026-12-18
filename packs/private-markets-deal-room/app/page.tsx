'use client';

import { AlertTriangle, ArrowRight, FileText, Search } from 'lucide-react';
import Link from 'next/link';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Drawer } from '@/components/Drawer';
import { Reasoning } from '@/components/Reasoning';
import { ErrorNote, Ledger, SampleAi, Skeleton, SourceBadge, Stat, musd, pct, times } from '@/components/ui';
import { useAsync } from '@/components/useAsync';
import { useParam } from '@/components/useParam';
import { data } from '@/lib/client';
import type { Deal, Exposure, Overview } from '@/lib/types';

const STAGES = ['Sourced', 'Screening', 'Diligence', 'IC review', 'Signed'];
const FUND_COLORS: Record<string, string> = { F2: 'var(--slate)', F3: 'var(--brass)', F4: 'var(--ok)' };
const short = (name: string) => name.replace('Growth Buyout ', '');

function ExposureBars({ rows }: { rows: Exposure[] }) {
  const max = Math.max(50, ...rows.map((r) => r.pct));
  const limit = rows[0]?.limit ?? 35;
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.sector} className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_4rem] items-center gap-3 text-xs">
          <span className="truncate" title={r.sector}>{r.sector}</span>
          <div className="relative h-4" style={{ background: 'var(--surface-2)' }}>
            <div className="absolute inset-y-0 left-0" style={{ width: `${(r.pct / max) * 100}%`, background: r.overLimit ? 'var(--breach)' : 'var(--slate)' }} />
            <div className="absolute inset-y-[-3px] w-px" style={{ left: `${(limit / max) * 100}%`, background: 'var(--ink)' }} title={`Limit ${limit}%`} />
          </div>
          <span className="mono text-right" style={r.overLimit ? { color: 'var(--breach)', fontWeight: 700 } : undefined}>{pct(r.pct)}</span>
        </div>
      ))}
      <div className="text-[11px] muted pt-1">Cost of held companies as a share of fund commitments. The black tick is the {limit}% sector limit.</div>
    </div>
  );
}

function DealCard({ d, onOpen }: { d: Deal; onOpen: () => void }) {
  const over = d.sectorPctIfClosed > d.sectorLimit;
  return (
    <button onClick={onOpen} className="ledger w-full text-left p-3 hover:border-[var(--brass)] transition-colors">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0"><div className="font-semibold text-sm truncate">{d.project}</div><div className="text-xs muted truncate">{d.target}</div></div>
        <span className="mono text-xs shrink-0">${d.ev}M</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 mt-2">
        <span className="pill pill-neutral">{d.sector}</span>
        {d.memoFile && <span className="pill pill-brass"><FileText className="w-3 h-3" aria-hidden />IC memo</span>}
        {over && <span className="pill pill-watch" title="Sector share of Fund IV commitments if this deal closed">{pct(d.sectorPctIfClosed, 0)} sector if closed</span>}
      </div>
    </button>
  );
}

function DealDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: d, error, loading } = useAsync(() => data.deal(id), [id]);
  return (
    <Drawer title={d?.deal ? `${d.deal.project} · ${d.deal.target}` : 'Deal'} onClose={onClose}>
      {loading && <Reasoning kind="similar" />}
      {error && <ErrorNote error={error} />}
      {d && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat label="Stage" value={<span className="text-base">{d.deal.stage}</span>} />
            <Stat label="Enterprise value" value={`$${d.deal.ev}M`} note={`${d.deal.entryMultiple.toFixed(1)}x EBITDA`} />
            <Stat label="Equity check" value={`$${d.deal.equityCheck}M`} note="45% of EV (estimate)" />
            <Stat label="Sector if closed" value={pct(d.deal.sectorPctIfClosed)} note={`Limit ${d.deal.sectorLimit}% of Fund IV`} tone={d.deal.sectorPctIfClosed > d.deal.sectorLimit ? 'breach' : undefined} />
          </div>
          {d.fields.some((f) => f.value) ? (
            <Ledger title="From the IC memo" sub="Fields read from the PDF with AI_EXTRACT" right={d.deal.memoFile && <Link className="text-xs underline" href={`/documents/?file=${d.deal.memoFile}`}>Open {d.deal.memoFile}</Link>}>
              <dl className="grid sm:grid-cols-[9rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
                {d.fields.filter((f) => ['leverage', 'thesis', 'key_risks'].includes(f.key)).map((f) => (
                  <div key={f.key} className="contents"><dt className="smallcaps pt-0.5">{f.label}</dt><dd className="text-2">{f.value}</dd></div>
                ))}
              </dl>
            </Ledger>
          ) : <p className="text-sm muted">No IC memo yet for this deal, so there is nothing to compare.</p>}
          {d.similar.length > 0 && (
            <Ledger title={<span className="inline-flex items-center gap-2"><Search className="w-4 h-4" aria-hidden />Similar past deals</span>}
              sub="Cortex Search over every IC memo, queried with this memo's thesis and risks" right={<SampleAi p={d} />}>
              <ol className="space-y-3">
                {d.similar.map((s) => {
                  const bad = /written down/i.test(s.outcome);
                  return (
                    <li key={s.dealId} className="p-3" style={{ border: `1px solid ${bad ? 'var(--breach)' : 'var(--rule)'}`, background: bad ? 'var(--breach-soft)' : 'transparent' }}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-sm">{s.project} · {s.target}</span>
                        <span className={`pill ${bad ? 'pill-breach' : 'pill-neutral'}`}>{bad && <AlertTriangle className="w-3 h-3" aria-hidden />}{s.outcome}</span>
                      </div>
                      <p className="text-xs text-2 mt-1.5">{s.snippet}…</p>
                      <div className="flex flex-wrap gap-3 mt-2 text-[11px] muted">
                        <span className="mono">similarity {s.score.toFixed(2)}</span>
                        <Link className="underline" href={`/documents/?file=${s.file}`}>{s.file}</Link>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </Ledger>
          )}
        </>
      )}
    </Drawer>
  );
}

export default function FundsPage() {
  const { data: o, error } = useAsync<Overview>(() => data.overview(), []);
  const [deal, setDeal] = useParam('deal');
  if (error) return <ErrorNote error={error} />;
  const tot = o && o.funds.reduce((a, f) => ({ c: a.c + f.commitment, called: a.called + f.called, d: a.d + f.distributed, n: a.n + f.nav }), { c: 0, called: 0, d: 0, n: 0 });
  const over = o?.exposure.filter((e) => e.overLimit) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="serif text-[28px] leading-tight">Funds and pipeline</h1>
          <p className="text-sm muted">Three buyout funds, NAV as of 30 Sep 2026. Figures in USD millions.</p>
        </div>
        <SourceBadge p={o} what="FUND_METRICS · PIPELINE · SECTOR_EXPOSURE" />
      </div>

      {o && (o.alerts.breaches > 0 || o.alerts.missedTwice > 0 || over.length > 0) && (
        <Link href="/monitoring/" className="ledger flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 no-underline" style={{ borderColor: 'var(--breach)', background: 'var(--breach-soft)' }}>
          <span className="inline-flex items-center gap-2 font-semibold text-sm" style={{ color: 'var(--breach)' }}><AlertTriangle className="w-4 h-4" aria-hidden />Needs attention</span>
          <span className="text-sm">{o.alerts.breaches} covenant breach{o.alerts.breaches === 1 ? '' : 'es'}</span>
          <span className="text-sm">{o.alerts.missedTwice} holding missed EBITDA plan twice</span>
          {over.map((e) => <span key={e.fundId + e.sector} className="text-sm">{e.sector} at {pct(e.pct, 0)} of {short(e.fundName)}</span>)}
          <span className="ml-auto inline-flex items-center gap-1 text-sm font-semibold">Portfolio monitoring<ArrowRight className="w-4 h-4" aria-hidden /></span>
        </Link>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {tot ? <>
          <Stat label="Commitments" value={musd(tot.c, 0)} note={`${o!.funds.length} funds`} />
          <Stat label="Called" value={musd(tot.called, 0)} note={pct((tot.called / tot.c) * 100, 0) + ' of commitments'} />
          <Stat label="Distributed" value={musd(tot.d, 0)} />
          <Stat label="NAV" value={musd(tot.n, 0)} />
          <Stat label="Open pipeline" value={`$${o!.pipeline.reduce((a, d) => a + d.ev, 0).toLocaleString()}M`} note={`${o!.pipeline.length} deals, enterprise value`} />
        </> : Array.from({ length: 5 }, (_, i) => <div key={i} className="ledger p-4"><Skeleton lines={2} /></div>)}
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        {(o?.funds ?? [null, null, null]).map((f, i) => (
          <section key={f?.fundId ?? i} className="ledger">
            {f ? <>
              <div className="ledger-head">
                <div><h2 className="serif text-[18px]">{f.fundName}</h2><p className="text-xs muted">Vintage {f.vintage} · {f.status} · {f.lpCount} LPs</p></div>
                <span className="w-2.5 h-2.5" style={{ background: FUND_COLORS[f.fundId] }} aria-hidden />
              </div>
              <div className="ledger-body grid grid-cols-3 gap-y-3 gap-x-2">
                {[['Net IRR', f.netIrr === null ? '—' : pct(f.netIrr)], ['TVPI', times(f.tvpi)], ['DPI', times(f.dpi)], ['Commitment', musd(f.commitment, 0)], ['Called', musd(f.called, 0)], ['NAV', musd(f.nav, 0)]].map(([l, v]) => (
                  <div key={l}><div className="smallcaps">{l}</div><div className="mono text-[17px]">{v}</div></div>
                ))}
              </div>
            </> : <div className="p-5"><Skeleton /></div>}
          </section>
        ))}
      </div>

      <div className="grid lg:grid-cols-5 gap-4">
        <Ledger title="Net asset value by quarter" sub="Unrealized holdings at fair value" className="lg:col-span-3">
          {o ? (
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={o.nav} margin={{ left: 0, right: 8, top: 8 }}>
                  <CartesianGrid stroke="var(--rule)" vertical={false} />
                  <XAxis dataKey="quarter" tickFormatter={(q: string) => (q.endsWith('12-31') ? q.slice(0, 4) : '')} tick={{ fontSize: 11, fill: 'var(--ink-3)' }} interval={0} tickLine={false} axisLine={{ stroke: 'var(--rule-2)' }} />
                  <YAxis tickFormatter={(v: number) => `$${v}M`} tick={{ fontSize: 11, fill: 'var(--ink-3)' }} width={58} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--rule-2)', fontSize: 12 }} formatter={(v) => musd(Number(v))} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  {o.funds.map((f) => <Line isAnimationActive={false} key={f.fundId} dataKey={f.fundId} name={short(f.fundName)} stroke={FUND_COLORS[f.fundId]} strokeWidth={2} dot={false} connectNulls={false} />)}
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : <Skeleton lines={6} />}
        </Ledger>
        <Ledger title="Sector concentration" sub="Healthcare Services leads in both active funds" className="lg:col-span-2">
          {o ? (
            <div className="space-y-5">
              {['F3', 'F4'].map((fid) => {
                const rows = o.exposure.filter((e) => e.fundId === fid);
                return <div key={fid}><div className="smallcaps mb-2">{short(rows[0]?.fundName ?? fid)}</div><ExposureBars rows={rows} /></div>;
              })}
            </div>
          ) : <Skeleton lines={6} />}
        </Ledger>
      </div>

      <Ledger title="Deal pipeline" sub="Open deals for Fund IV by stage. Open a deal to compare it with past IC memos." right={o && <span className="text-xs muted">{o.pipeline.length} open deals</span>}>
        {o ? (
          <div className="scroll-x">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-x-3 gap-y-5 md:min-w-[900px]">
              {STAGES.map((s) => {
                const ds = o.pipeline.filter((d) => d.stage === s);
                return (
                  <div key={s} className="min-w-0">
                    <div className="flex items-baseline justify-between border-b pb-1.5 mb-2" style={{ borderColor: 'var(--rule-2)' }}>
                      <span className="smallcaps">{s}</span><span className="mono text-xs muted">{ds.length} · ${ds.reduce((a, d) => a + d.ev, 0)}M</span>
                    </div>
                    <div className="space-y-2">{ds.map((d) => <DealCard key={d.dealId} d={d} onOpen={() => setDeal(d.dealId)} />)}</div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : <Skeleton lines={5} />}
      </Ledger>

      {deal && <DealDrawer id={deal} onClose={() => setDeal(null)} />}
    </div>
  );
}
