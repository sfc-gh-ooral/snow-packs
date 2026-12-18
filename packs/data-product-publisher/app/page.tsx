'use client';

import { CalendarClock, Database, Layers, Share2 } from 'lucide-react';
import { Fragment, useState } from 'react';
import { Drawer, ErrorBox, Kpi, PageHeader, Skeleton, SourceTag, TIER_COLOR, TierPill, fmt, usd } from '@/components/ui';
import { useAsync } from '@/components/useAsync';
import { data } from '@/lib/client';
import type { Entitlement, TableInfo, Tier } from '@/lib/dpp-data';
import { TIERS } from '@/lib/dpp-data';

const ACCESS_STYLE: Record<Entitlement['access'], React.CSSProperties> = {
  Full: { background: 'var(--jade-soft)', color: 'var(--jade)' },
  Partial: { background: 'var(--copper-soft)', color: 'var(--copper)' },
  None: { background: 'transparent', color: 'var(--muted)' },
};

function ColumnBar({ t }: { t: TableInfo }) {
  const n = t.columns.length;
  return (
    <div>
      <div className="flex h-2 rounded-full overflow-hidden" aria-hidden>
        {TIERS.map((tier) => {
          const k = t.columns.filter((c) => c.minTier === tier).length;
          return k ? <span key={tier} style={{ width: `${(k / n) * 100}%`, background: TIER_COLOR[tier] }} /> : null;
        })}
      </div>
      <div className="flex flex-wrap gap-x-3 mt-1.5 text-[11.5px] text-2">
        {TIERS.map((tier) => {
          const k = t.columns.filter((c) => c.minTier === tier).length;
          return k ? <span key={tier}><span style={{ color: TIER_COLOR[tier] }}>●</span> {k} {tier}</span> : null;
        })}
      </div>
    </div>
  );
}

export default function CatalogPage() {
  const { data: c, error, loading } = useAsync(() => data.catalog(), []);
  const [open, setOpen] = useState<TableInfo | null>(null);

  return (
    <>
      <PageHeader title="Product catalog"
        sub="Northwind Issuer Intelligence: five provider datasets packaged in three tiers. Each tier is a database role carried by its own share, so subscribers query the data in place."
        powered={['Secure Data Sharing', 'Database roles', 'Secure views']}>
        <SourceTag p={c?.provenance} />
      </PageHeader>

      {error && <ErrorBox error={error} />}
      {loading && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={96} />)}</div>}

      {c && (
        <div className="space-y-8">
          <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
            <Kpi label="Datasets" value={String(c.tables.length)} note={`${c.tables.reduce((s, t) => s + t.columns.length, 0)} columns in the product`} />
            <Kpi label="Tiers" value={String(c.tiers.length)} note="Basic, Standard, Premium" />
            <Kpi label="Subscribers" value={String(c.tiers.reduce((s, t) => s + t.consumers, 0))} note="fictional firms" />
            <Kpi label="Shares" value={String(c.shares.length)} note={`one per tier · ${c.shares.reduce((s, x) => s + x.consumerAccounts, 0)} consumer accounts added`} />
          </div>

          <section aria-labelledby="tiers-h">
            <h2 id="tiers-h" className="serif text-2xl mb-3">Tiers</h2>
            <div className="grid gap-4 md:grid-cols-3">
              {c.tiers.map((t) => (
                <div key={t.tier} className="card p-5 fade-up" style={{ borderTop: `4px solid ${TIER_COLOR[t.tier]}` }}>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="serif text-[26px]" style={{ color: TIER_COLOR[t.tier] }}>{t.tier}</h3>
                    <span className="text-sm tabular text-2">{usd(t.listPriceUsd)} / yr list</span>
                  </div>
                  <p className="text-sm text-2 mb-4 min-h-[40px]">{t.description}</p>
                  <dl className="grid grid-cols-3 gap-2 text-center mb-4">
                    {[['Tables', t.tables], ['Columns', t.columns], ['Subscribers', t.consumers]].map(([k, v]) => (
                      <div key={k} className="inset py-2"><dt className="eyebrow">{k}</dt><dd className="serif text-2xl tabular">{v}</dd></div>
                    ))}
                  </dl>
                  <div className="text-xs text-2 space-y-1">
                    <div className="flex items-center gap-1.5"><Share2 className="w-3.5 h-3.5" aria-hidden /><code>{t.shareName}</code></div>
                    <div className="flex items-center gap-1.5"><Layers className="w-3.5 h-3.5" aria-hidden />database role <code>{t.databaseRole}</code></div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="ds-h">
            <div className="flex items-baseline justify-between gap-3 mb-3">
              <h2 id="ds-h" className="serif text-2xl">Datasets and freshness</h2>
              <span className="text-xs muted">As of {c.asOf} · select a dataset for its columns</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {c.tables.map((t) => (
                <button key={t.table} onClick={() => setOpen(t)} className="card p-5 text-left fade-up hover:border-[var(--jade)] transition-colors">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <h3 className="font-semibold">{t.displayName}</h3>
                    <span className="pill pill-line">from {t.minTier}</span>
                  </div>
                  <code className="text-xs">PRODUCT.{t.table}</code>
                  <p className="text-sm text-2 my-3">{t.description}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-2 mb-3">
                    <span className="inline-flex items-center gap-1"><CalendarClock className="w-3.5 h-3.5" aria-hidden />{t.cadence}{t.latestDate ? ` · latest ${t.latestDate}` : ''}</span>
                    <span className="inline-flex items-center gap-1"><Database className="w-3.5 h-3.5" aria-hidden />{fmt(t.rowCount)} rows</span>
                  </div>
                  <ColumnBar t={t} />
                </button>
              ))}
            </div>
          </section>

          <section aria-labelledby="ent-h" className="card p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
              <h2 id="ent-h" className="serif text-2xl">Entitlement matrix</h2>
              <div className="flex gap-2 text-xs">
                {(['Full', 'Partial', 'None'] as const).map((a) => <span key={a} className="pill" style={ACCESS_STYLE[a]}>{a}</span>)}
              </div>
            </div>
            <p className="text-sm text-2 mb-4">What each subscriber can read, derived from its tier. Partial means some columns come back masked.</p>
            <ul className="md:hidden space-y-2">
              {[...new Set(c.entitlements.map((e) => e.consumerId))].map((id) => {
                const rows = c.entitlements.filter((e) => e.consumerId === id);
                return (
                  <li key={id} className="inset p-3">
                    <div className="flex items-center justify-between gap-2 mb-2"><span className="font-medium">{rows[0].consumerName}</span><TierPill tier={rows[0].tier as Tier} /></div>
                    <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-sm items-center">
                      {c.tables.map((t) => {
                        const a = rows.find((r) => r.table === t.table)?.access ?? 'None';
                        return <Fragment key={t.table}><dt className="text-2">{t.displayName}</dt><dd><span className="pill" style={ACCESS_STYLE[a]}>{a}</span></dd></Fragment>;
                      })}
                    </dl>
                  </li>
                );
              })}
            </ul>
            <div className="scroll-x hidden md:block">
              <table className="tbl min-w-[720px]">
                <thead><tr><th>Subscriber</th><th>Tier</th>{c.tables.map((t) => <th key={t.table}>{t.displayName}</th>)}</tr></thead>
                <tbody>
                  {[...new Set(c.entitlements.map((e) => e.consumerId))].map((id) => {
                    const rows = c.entitlements.filter((e) => e.consumerId === id);
                    return (
                      <tr key={id}>
                        <td className="font-medium whitespace-nowrap">{rows[0].consumerName}</td>
                        <td><TierPill tier={rows[0].tier as Tier} /></td>
                        {c.tables.map((t) => {
                          const a = rows.find((r) => r.table === t.table)?.access ?? 'None';
                          return <td key={t.table}><span className="pill" style={ACCESS_STYLE[a]}>{a}</span></td>;
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      <Drawer open={!!open} onClose={() => setOpen(null)} title={open?.displayName ?? ''}>
        {open && (
          <div className="space-y-4">
            <p className="text-sm text-2">{open.description}</p>
            <div className="flex flex-wrap gap-2 text-xs"><span className="pill pill-line">{open.grain}</span><span className="pill pill-line">{open.cadence} refresh</span>
              <span className="pill pill-line">{fmt(open.rowCount)} rows</span></div>
            <div className="card scroll-x">
              <table className="tbl">
                <thead><tr><th>Column</th><th>Tier</th><th>Meaning</th></tr></thead>
                <tbody>
                  {open.columns.map((col) => (
                    <tr key={col.column}>
                      <td><code className="text-xs">{col.column}</code><div className="text-xs muted mt-0.5">{col.dataType}</div></td>
                      <td><TierPill tier={col.minTier} /></td>
                      <td className="text-2">{col.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs muted">Columns above a subscriber&apos;s tier return NULL through a Dynamic Data Masking policy that checks the tier&apos;s database role with IS_DATABASE_ROLE_IN_SESSION.</p>
          </div>
        )}
      </Drawer>
    </>
  );
}
