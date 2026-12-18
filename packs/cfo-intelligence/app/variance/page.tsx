'use client';

import { Filter, Percent } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useFinance } from '@/components/Shell';
import { Badge, Card, ErrorBox, PageHead, PhoneRows, Skeleton, SourceNote, tone, usd } from '@/components/ui';
import { useAsync } from '@/components/useAsync';
import { fetchVariance } from '@/lib/client';
import { period, REPORT_LINES, type Variance } from '@/lib/types';

export default function VariancePage() {
  const { period: p, persona } = useFinance();
  const { data, error, loading } = useAsync(() => fetchVariance(persona, p), [persona, p]);
  return (
    <>
      <PageHead title="Budget versus actual" lede={`${period(p).label}. Every line by entity and cost center, ranked by impact on pre-tax income.`}
        right={data && <SourceNote source={data.source} />} />
      {error && <ErrorBox error={error} />}
      {loading && <Skeleton h={420} />}
      {data && <Body v={data} />}
    </>
  );
}

function Body({ v }: { v: Variance }) {
  const [entity, setEntity] = useState('all');
  const [line, setLine] = useState('all');
  const [cc, setCc] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const entities = [...new Map(v.rows.map((r) => [r.ENTITY_ID, r.ENTITY_NAME])).entries()];
  const val = (r: Variance['rows'][number]) => (cc ? r.VAR_CC : r.VAR);
  const rows = useMemo(() => v.rows.filter((r) => (entity === 'all' || r.ENTITY_ID === entity) && (line === 'all' || r.REPORT_LINE === line))
    .sort((a, b) => Math.abs(val(b)) - Math.abs(val(a)) || a.COST_CENTER_ID.localeCompare(b.COST_CENTER_ID) || a.ACCOUNT.localeCompare(b.ACCOUNT)),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [v, entity, line, cc]);
  const shown = showAll ? rows : rows.slice(0, 12);
  const max = Math.max(...rows.map((r) => Math.abs(val(r))), 1);
  const bridge = REPORT_LINES.map((l) => ({ l: l.replace('Provision for credit losses', 'Provision'),
    v: +(v.rows.filter((r) => r.REPORT_LINE === l && (entity === 'all' || r.ENTITY_ID === entity)).reduce((s, r) => s + val(r), 0) / 1e6).toFixed(2) }));
  const fx = v.rows.filter((r) => entity === 'all' || r.ENTITY_ID === entity).reduce((s, r) => s + r.FX, 0);
  const nii = v.nii.filter((n) => entity === 'all' || n.ENTITY_ID === entity);
  const ORDER = ['MFG-US', 'MFG-UK', 'MFG-EU', 'MFG-CA'];
  const niiByEnt = [...new Map(nii.map((n) => [n.ENTITY_ID, n.ENTITY_NAME])).entries()].sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0])).map(([id, name]) => ({
    name: name.replace('Marrowind ', ''), id,
    vol: nii.filter((n) => n.ENTITY_ID === id).reduce((s, n) => s + n.VOLUME, 0), rate: nii.filter((n) => n.ENTITY_ID === id).reduce((s, n) => s + n.RATE, 0) }));

  return (
    <div className="space-y-5">
      <div className="card p-3 flex flex-wrap items-center gap-3">
        <Filter className="w-4 h-4 text-3" aria-hidden />
        <label className="viewas text-sm"><span className="text-3 text-xs">Entity</span>
          <select value={entity} onChange={(e) => setEntity(e.target.value)}><option value="all">All visible</option>{entities.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>
        <label className="viewas text-sm"><span className="text-3 text-xs">Line</span>
          <select value={line} onChange={(e) => setLine(e.target.value)}><option value="all">All P&L lines</option>{REPORT_LINES.map((l) => <option key={l}>{l}</option>)}</select></label>
        <label className="flex items-center gap-2 text-xs text-2"><input type="checkbox" checked={cc} onChange={(e) => setCc(e.target.checked)} />Constant currency (actuals at budget FX)</label>
        <span className="ml-auto text-xs text-3">FX translation effect in view: <span className={`num font-semibold ${tone(fx)}`}>{usd(fx, true)}</span></span>
      </div>

      <div className="grid gap-5 items-start lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card eyebrow="Bridge" title={`Variance to budget by P&L line${cc ? ' (constant currency)' : ''}`}>
          <div style={{ height: 220 }}>
            <ResponsiveContainer>
              <BarChart data={bridge} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
                <CartesianGrid stroke="var(--rule)" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 12, fill: 'var(--ink-3)' }} unit="M" tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="l" width={150} tick={{ fontSize: 12, fill: 'var(--ink-2)' }} tickLine={false} axisLine={false} />
                <ReferenceLine x={0} stroke="var(--ink)" />
                <Tooltip formatter={(x) => `$${x}M`} contentStyle={{ background: 'var(--sheet)', border: '1px solid var(--rule)', borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="v" name="Variance" radius={4} maxBarSize={24}>{bridge.map((b) => <Cell key={b.l} fill={b.v >= 0 ? 'var(--fav)' : 'var(--unfav)'} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-3">Positive is favorable to pre-tax income. Expense over budget shows as unfavorable.</p>
        </Card>
        <Card eyebrow="Net interest income" title="Rate versus volume, at budget FX" right={<Badge><Percent className="w-3 h-3" aria-hidden />NII_RATE_VOLUME</Badge>}>
          <div className="space-y-3">
            {niiByEnt.map((n) => (
              <div key={n.id}>
                <div className="flex justify-between text-sm mb-1"><span className="font-semibold">{n.name}</span>
                  <span className={`num font-semibold ${tone(n.vol + n.rate)}`}>{usd(n.vol + n.rate, true)}</span></div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg p-2" style={{ background: 'var(--sheet-2)' }}><div className="text-3">Volume (balances)</div><div className={`num font-semibold ${tone(n.vol)}`}>{usd(n.vol, true)}</div></div>
                  <div className="rounded-lg p-2" style={{ background: 'var(--sheet-2)' }}><div className="text-3">Rate (yields, deposit cost)</div><div className={`num font-semibold ${tone(n.rate)}`}>{usd(n.rate, true)}</div></div>
                </div>
                {n.rate > 0 && n.vol < -1e6 && n.vol + n.rate > 0 && <div className="text-xs mt-1 unfav">Beats plan on rate only: balances are below plan.</div>}
              </div>))}
            {nii.length > 0 && (
              <details className="text-xs">
                <summary className="cursor-pointer text-2">Product detail</summary>
                <PhoneRows rows={nii.map((n) => ({ key: n.ENTITY_ID + n.PRODUCT, title: `${n.ENTITY_ID.slice(4)} · ${n.PRODUCT}`, cells: [
                  ['Avg bal (LC M)', n.AVG_BALANCE_M.toLocaleString()], ['Plan bal', n.BUDGET_BALANCE_M.toLocaleString(), 'text-2'], ['Volume', usd(n.VOLUME, true), tone(n.VOLUME)],
                  ['Rate', `${(n.AVG_RATE * 100).toFixed(2)}%`], ['Plan rate', `${(n.BUDGET_RATE * 100).toFixed(2)}%`, 'text-2'], ['Rate effect', usd(n.RATE, true), tone(n.RATE)]] }))} />
                <div className="tbl-wrap mt-2 hidden md:block"><table className="tbl"><thead><tr><th>Product</th><th>Avg bal (LC M)</th><th>Plan bal</th><th>Rate</th><th>Plan rate</th><th>Volume</th><th>Rate</th></tr></thead>
                  <tbody>{nii.map((n) => <tr key={n.ENTITY_ID + n.PRODUCT}><td>{n.ENTITY_ID.slice(4)} · {n.PRODUCT}</td><td className="num">{n.AVG_BALANCE_M.toLocaleString()}</td><td className="num text-2">{n.BUDGET_BALANCE_M.toLocaleString()}</td>
                    <td className="num">{(n.AVG_RATE * 100).toFixed(2)}%</td><td className="num text-2">{(n.BUDGET_RATE * 100).toFixed(2)}%</td>
                    <td className={`num ${tone(n.VOLUME)}`}>{usd(n.VOLUME, true)}</td><td className={`num ${tone(n.RATE)}`}>{usd(n.RATE, true)}</td></tr>)}</tbody></table></div>
              </details>)}
          </div>
        </Card>
      </div>

      <Card eyebrow="Ranked" title={`Largest variances by line and cost center (${rows.length} lines)`}>
        <PhoneRows rows={shown.map((r) => ({ key: `${r.ENTITY_ID}-${r.COST_CENTER_ID}-${r.ACCOUNT}`, title: `${r.ACCOUNT_NAME} · ${r.COST_CENTER_NAME}`,
          sub: `${r.ENTITY_NAME} · ${r.COST_CENTER_ID}${r.VENDOR ? ` · Vendor: ${r.VENDOR}` : ''}`,
          cells: [['Variance', usd(val(r), true), `font-semibold ${tone(val(r))}`], ['Actual', usd(r.ACTUAL)], ['Budget', usd(r.BUDGET), 'text-2'],
            ['At budget FX', usd(r.VAR_CC, true), tone(r.VAR_CC)], ['FX effect', usd(r.FX, true), Math.abs(r.FX) < 5e4 ? 'text-3' : tone(r.FX)]] }))} />
        <div className="tbl-wrap hidden md:block">
          <table className="tbl">
            <thead><tr><th>Line</th><th>Actual</th><th>Budget</th><th>Variance</th><th style={{ minWidth: 140 }}>Impact</th><th>At budget FX</th><th>FX effect</th></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={`${r.ENTITY_ID}-${r.COST_CENTER_ID}-${r.ACCOUNT}`}>
                  <td><div className="font-semibold whitespace-normal" style={{ minWidth: 220 }}>{r.ACCOUNT_NAME} · {r.COST_CENTER_NAME}</div>
                    <div className="text-xs text-3 whitespace-normal">{r.ENTITY_NAME} · {r.COST_CENTER_ID}{r.VENDOR ? ` · Vendor: ${r.VENDOR}` : ''}</div></td>
                  <td className="num">{usd(r.ACTUAL)}</td><td className="num text-2">{usd(r.BUDGET)}</td>
                  <td className={`num font-semibold ${tone(val(r))}`}>{usd(val(r), true)}</td>
                  <td><div className="varbar"><span className={`varbar-fill ${val(r) >= 0 ? 'fav' : 'unfav'}`} style={{ width: `${(Math.abs(val(r)) / max) * 100}%` }} /></div></td>
                  <td className={`num ${tone(r.VAR_CC)}`}>{usd(r.VAR_CC, true)}</td>
                  <td className={`num ${Math.abs(r.FX) < 5e4 ? 'text-3' : tone(r.FX)}`}>{usd(r.FX, true)}</td>
                </tr>))}
            </tbody>
          </table>
        </div>
        {rows.length > 12 && <button className="btn mt-3" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show top 12' : `Show all ${rows.length}`}</button>}
      </Card>
    </div>
  );
}
