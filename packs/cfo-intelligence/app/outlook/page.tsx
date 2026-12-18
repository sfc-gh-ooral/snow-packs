'use client';

import { Play, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Reasoning } from '@/components/Reasoning';
import { useFinance } from '@/components/Shell';
import { Badge, Card, ErrorBox, Kpi, PageHead, PhoneRows, Skeleton, SourceNote, tone, usd } from '@/components/ui';
import { useAsync } from '@/components/useAsync';
import { fetchOutlook, runForecast } from '@/lib/client';
import { type ForecastRun, type Outlook, REPORT_LINES } from '@/lib/types';

export default function OutlookPage() {
  const { persona } = useFinance();
  const [nonce, setNonce] = useState(0);
  const { data, error, loading } = useAsync(() => fetchOutlook(persona), [persona, nonce], true);
  const [busy, setBusy] = useState(false);
  const [run, setRun] = useState<ForecastRun>();
  const [runErr, setRunErr] = useState<string>();
  const rerun = async () => {
    setBusy(true); setRunErr(undefined); setRun(undefined);
    try { setRun(await runForecast(persona)); setNonce((n) => n + 1); } catch (e) { setRunErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  return (
    <>
      <PageHead title="Full-year outlook" lede="Ten closed months plus a driver-based forecast for November and December, against the budget and the Q2 reforecast."
        right={data && <SourceNote source={data.source} />} />
      {error && <ErrorBox error={error} />}
      {loading && !data && <Skeleton h={380} />}
      {data && <Body o={data} />}
      <Card className="mt-5" eyebrow="Snowpark" title="Rerun the driver-based forecast"
        right={<button className="btn btn-primary" onClick={rerun} disabled={busy}><Play className="w-4 h-4" aria-hidden />{busy ? 'Running…' : 'Run forecast'}</button>}>
        <p className="text-sm text-2 mb-3">The <code>RUN_DRIVER_FORECAST</code> Snowpark Python procedure projects each loan, deposit and borrowing balance on its last three months’ trend at the latest rate, and runs every fee and expense line at its three-month average. It replaces the November and December lines in <code>FORECAST_DRIVER</code>.</p>
        {busy && <Reasoning kind="forecast" />}
        {runErr && <ErrorBox error={runErr} />}
        {run && <div className="flex flex-wrap items-center gap-2 text-sm"><Sparkles className="w-4 h-4 fav" aria-hidden /><span className="font-semibold">{run.result}</span>
          <Badge kind={run.source === 'live' ? 'fav' : 'sample'}>{run.source === 'live' ? `Live run · ${(run.ms / 1000).toFixed(1)}s` : `Sample run (captured live run took ${(run.ms / 1000).toFixed(1)}s)`}</Badge></div>}
      </Card>
    </>
  );
}

function Body({ o }: { o: Outlook }) {
  const [entity, setEntity] = useState('all');
  const ents = [...new Map(o.rows.map((r) => [r.ENTITY_ID, r.ENTITY_NAME])).entries()];
  const rows = o.rows.filter((r) => entity === 'all' || r.ENTITY_ID === entity);
  const s = (xs: typeof rows) => ({ ytd: xs.reduce((a, x) => a + x.YTD, 0), f: xs.reduce((a, x) => a + x.FCST, 0), o: xs.reduce((a, x) => a + x.OUTLOOK, 0), b: xs.reduce((a, x) => a + x.BUDGET, 0), q2: xs.reduce((a, x) => a + x.YTD + x.Q2_OPEN, 0) });
  const t = s(rows);
  const lines = REPORT_LINES.map((l) => ({ l, ...s(rows.filter((r) => r.REPORT_LINE === l)) }));
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="FY2026 pre-tax outlook" value={usd(t.o)} delta={t.o - t.b} sub={`Budget ${usd(t.b)}`} />
        <Kpi label="Closed, Jan to Oct" value={usd(t.ytd)} sub="Actual, at actual FX rates" />
        <Kpi label="Forecast, Nov and Dec" value={usd(t.f)} sub="Snowpark driver forecast" />
        <Kpi label="Q2 reforecast basis" value={usd(t.q2)} delta={t.o - t.q2} deltaLabel="outlook vs Q2 reforecast" sub="Closed months + Q2 view of Nov–Dec" />
      </div>
      <Card eyebrow="Outlook" title="Full year by P&L line (USD)" right={<div className="flex flex-wrap items-center gap-2">
        <select className="viewas-select" value={entity} onChange={(e) => setEntity(e.target.value)} aria-label="Entity"
          style={{ background: 'var(--sheet-2)', border: '1px solid var(--rule)', borderRadius: 8, padding: '5px 8px', fontSize: 13 }}>
          <option value="all">Group (all visible)</option>{ents.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>
        <Badge>Forecast run {o.run.RUN_AT || 'n/a'} · {o.run.LINES} lines</Badge></div>}>
        <PhoneRows rows={[...lines, { l: 'Pre-tax income', ...t }].map((r, i) => ({
          key: r.l, title: r.l, total: i === lines.length,
          cells: [['FY outlook', usd(r.o), 'font-semibold'], ['FY budget', usd(r.b), 'text-2'], ['Gap to budget', usd(r.o - r.b, true), `font-semibold ${tone(r.o - r.b)}`],
            ['Jan–Oct actual', usd(r.ytd)], ['Nov–Dec forecast', usd(r.f)]] }))} />
        <div className="tbl-wrap hidden md:block">
          <table className="tbl">
            <thead><tr><th>Line</th><th>Jan–Oct actual</th><th>Nov–Dec forecast</th><th className="cons">FY outlook</th><th>FY budget</th><th>Gap to budget</th></tr></thead>
            <tbody>
              {lines.map((r) => (
                <tr key={r.l}><td>{r.l}</td><td className="num">{usd(r.ytd)}</td><td className="num">{usd(r.f)}</td><td className="num cons font-semibold">{usd(r.o)}</td>
                  <td className="num text-2">{usd(r.b)}</td><td className={`num font-semibold ${tone(r.o - r.b)}`}>{usd(r.o - r.b, true)}</td></tr>))}
              <tr className="total"><td>Pre-tax income</td><td className="num">{usd(t.ytd)}</td><td className="num">{usd(t.f)}</td><td className="num cons">{usd(t.o)}</td><td className="num">{usd(t.b)}</td><td className={`num ${tone(t.o - t.b)}`}>{usd(t.o - t.b, true)}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-3 mt-2">Expenses show as negative. Forecast months translate at October’s average rate; budget at budget rates. The run-rate method carries the card-processing vendor’s higher price into November and December.</p>
      </Card>
    </div>
  );
}
