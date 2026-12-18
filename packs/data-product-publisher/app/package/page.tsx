'use client';

import { Check, FileCode2, Lock, Share2, Sparkles, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Reasoning } from '@/components/Reasoning';
import { ErrorBox, Masked, PageHeader, Skeleton, SourceTag, TIER_COLOR, TierPill, TierRibbon, fmt } from '@/components/ui';
import { useAsync } from '@/components/useAsync';
import { data } from '@/lib/client';
import type { Cell, Catalog, ListingDraft, PreviewTable, Tier } from '@/lib/dpp-data';
import { PREVIEW_TABLES } from '@/lib/dpp-data';

const RANK: Record<Tier, number> = { Basic: 1, Standard: 2, Premium: 3 };
const LABEL: Record<PreviewTable, string> = {
  FUNDAMENTALS_QUARTERLY: 'Fundamentals', ESG_SCORES: 'ESG scores', DAILY_PRICES: 'Daily prices', CREDIT_EVENTS: 'Credit events',
};

function cell(v: Cell, masked: boolean) {
  if (v == null) return masked ? <Masked /> : <span className="muted">—</span>;
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return <span className="tabular">{v.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>;
  return v;
}

/** What one tier's share carries, column by column. */
function ShareContents({ c, tier }: { c: Catalog; tier: Tier }) {
  const share = c.shares.find((s) => s.tier === tier);
  return (
    <section className="card p-5" aria-labelledby="share-h">
      <div className="flex items-center gap-2 mb-1"><Share2 className="w-4 h-4" style={{ color: TIER_COLOR[tier] }} aria-hidden />
        <h2 id="share-h" className="serif text-2xl">The {tier} share</h2></div>
      <p className="text-sm text-2 mb-3">
        <code>{share?.name ?? `DPP_${tier.toUpperCase()}_SHARE`}</code> carries the database role <code>{tier.toUpperCase()}_TIER</code>.
        {' '}{share ? (share.consumerAccounts ? `${share.consumerAccounts} consumer accounts added.` : 'No consumer accounts added yet.') : ''}
      </p>
      {share && <ul className="text-xs text-2 mb-4 space-y-0.5">{share.grants.map((g) => <li key={g}>· {g}</li>)}</ul>}
      <div className="space-y-3">
        {c.tables.map((t) => {
          const granted = RANK[t.minTier] <= RANK[tier];
          const hidden = t.columns.filter((col) => RANK[col.minTier] > RANK[tier]);
          return (
            <div key={t.table} className="inset p-3">
              <div className="flex items-center justify-between gap-2">
                <code className="text-[12px]">PRODUCT.{t.table}</code>
                {granted ? <span className="pill pill-jade"><Check className="w-3 h-3" aria-hidden />secure view granted</span>
                  : <span className="pill pill-line"><Lock className="w-3 h-3" aria-hidden />not in {tier}</span>}
              </div>
              {granted && (
                <div className="text-xs text-2 mt-1.5">
                  {t.table === 'DAILY_PRICES' && tier === 'Basic' && <div>Rows: last 90 days only (filtered in the secure view).</div>}
                  {hidden.length ? <div>Masked: {hidden.map((h) => h.column.toLowerCase()).join(', ')}</div> : <div>All {t.columns.length} columns visible.</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function MaskingPreview() {
  const [table, setTable] = useState<PreviewTable>('ESG_SCORES');
  const { data: p, error, loading } = useAsync(() => data.maskPreview(table), [table]);
  return (
    <section className="card p-5" aria-labelledby="mask-h">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-1">
        <h2 id="mask-h" className="serif text-2xl">Masking preview by tier</h2>
        <SourceTag p={p?.provenance} />
      </div>
      <p className="text-sm text-2 mb-3">The same secure view, queried as each tier&apos;s preview role. Dynamic Data Masking returns NULL above the tier.</p>
      <div role="tablist" aria-label="Table" className="flex flex-wrap gap-1 mb-4">
        {PREVIEW_TABLES.map((t) => (
          <button key={t} role="tab" aria-selected={t === table} className="tab" aria-current={t === table ? 'page' : undefined} onClick={() => setTable(t)}>{LABEL[t]}</button>
        ))}
      </div>
      {error && <ErrorBox error={error} />}
      {loading && <Reasoning kind="preview" />}
      {p && !loading && (
        <div className="space-y-4">
          {p.tiers.map((t) => (
            <div key={t.tier} className="fade-up">
              <div className="flex flex-wrap items-center gap-2 mb-1.5 text-xs">
                <TierPill tier={t.tier} /><code>{t.role}</code>
                {t.rowCount != null && <span className="muted">{fmt(t.rowCount)} rows visible</span>}
              </div>
              {t.error ? (
                <div className="inset p-3 text-sm text-2 flex items-center gap-2"><Lock className="w-4 h-4" aria-hidden />{t.error}</div>
              ) : (
                <div className="scroll-x rounded-lg border" style={{ borderColor: 'var(--border)' }}>
                  <table className="tbl">
                    <thead><tr>{t.columns.map((col) => <th key={col}>{col.toLowerCase()}</th>)}</tr></thead>
                    <tbody>{t.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className="whitespace-nowrap">{cell(v, true)}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function manifest(d: ListingDraft, share: string) {
  const q = (s: string) => JSON.stringify(s);
  const indent = (s: string) => s.split('\n').map((l) => `  ${l}`).join('\n');
  return `CREATE EXTERNAL LISTING NORTHWIND_ISSUER_INTELLIGENCE_${d.tier.toUpperCase()}
  SHARE ${share}
  AS $$
title: ${q(d.title)}
subtitle: ${q(d.subtitle)}
description: |
${indent(d.description)}

  Ask in plain English with Cortex Analyst on PRODUCT.ISSUER_INTELLIGENCE_SV, for example:
${d.sampleQuestions.map((s) => `  - ${s}`).join('\n')}
listing_terms:
  type: "OFFLINE"
targets:
  accounts: ["<consumer_org>.<consumer_account>"]
usage_examples:
  - title: "Latest ESG scores"
    query: "SELECT * FROM PRODUCT.ESG_SCORES WHERE as_of_month = '2026-11-01'"
$$
  PUBLISH = FALSE REVIEW = FALSE;`;
}

function ListingDraftCard({ tier, share }: { tier: Tier; share: string }) {
  const saved = useAsync(() => data.listing(tier), [tier]);
  const [state, setState] = useState<{ tier: Tier; draft?: ListingDraft; busy?: boolean; error?: string }>({ tier });
  const cur = state.tier === tier ? state : { tier };
  const draft = cur.draft ?? saved.data ?? undefined;
  const [showYaml, setShowYaml] = useState(false);

  const run = async () => {
    setState({ tier, busy: true });
    try { setState({ tier, draft: await data.draftListing(tier) }); } catch (e) { setState({ tier, error: String((e as Error).message ?? e) }); }
  };

  return (
    <section className="card p-5" aria-labelledby="listing-h">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-1">
        <h2 id="listing-h" className="serif text-2xl">Private listing draft</h2>
        <button className="btn btn-primary" onClick={run} disabled={cur.busy}><Sparkles className="w-4 h-4" aria-hidden />{draft ? 'Redraft' : 'Draft'} with AI_COMPLETE</button>
      </div>
      <p className="text-sm text-2 mb-4">Listing copy and sample questions for the {tier} tier, written from its column descriptions. Saved as a draft; the app never publishes.</p>
      {cur.error && <ErrorBox error={cur.error} />}
      {cur.busy && <Reasoning kind="draft" tier={tier} />}
      {!cur.busy && saved.loading && <Skeleton h={180} />}
      {!cur.busy && draft && (
        <div className="fade-up space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs"><SourceTag p={draft.provenance} ai /><span className="muted">{draft.model} · {draft.createdAt}</span></div>
          <div className="inset p-4">
            <div className="serif text-[26px] leading-tight">{draft.title}</div>
            <div className="text-sm text-2 mt-1">{draft.subtitle}</div>
            <div className="md text-sm mt-3">{draft.description.split('\n').filter(Boolean).map((p, i) => <p key={i}>{p}</p>)}</div>
          </div>
          <div>
            <div className="eyebrow mb-1.5">Sample questions</div>
            <ul className="space-y-1.5">
              {draft.sampleQuestions.map((s) => (
                <li key={s} className="text-sm flex gap-2"><span style={{ color: TIER_COLOR[tier] }}>›</span><span>{s}</span></li>
              ))}
            </ul>
          </div>
          <button className="btn" onClick={() => setShowYaml((v) => !v)} aria-expanded={showYaml}>
            {showYaml ? <X className="w-4 h-4" aria-hidden /> : <FileCode2 className="w-4 h-4" aria-hidden />}{showYaml ? 'Hide' : 'Show'} listing manifest SQL
          </button>
          {showYaml && (
            <div>
              <pre className="inset p-3 text-[11.5px] leading-relaxed overflow-x-auto" style={{ fontFamily: 'var(--font-mono)' }}>{manifest(draft, share)}</pre>
              <p className="text-xs muted mt-1.5">Not run by the app. Creating a listing needs the provider terms accepted and a real consumer account; run it yourself or use Provider Studio.</p>
            </div>
          )}
        </div>
      )}
      {!cur.busy && !saved.loading && !draft && !cur.error && (
        <div className="inset p-4 text-sm text-2">No draft for {tier} yet. Draft one to see the listing copy and sample questions.</div>
      )}
    </section>
  );
}

function SemanticCard() {
  const { data: s, error } = useAsync(() => data.semanticView(), []);
  return (
    <section className="card p-5" aria-labelledby="sv-h">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-1">
        <h2 id="sv-h" className="serif text-2xl">Semantic view for natural language</h2>
        <SourceTag p={s?.provenance} />
      </div>
      {error && <ErrorBox error={error} />}
      {!s && !error && <Skeleton h={120} />}
      {s && (
        <>
          <p className="text-sm text-2 mb-3"><code>PRODUCT.{s.name}</code> ships in every share, so subscribers can ask questions with Cortex Analyst. It sits on the secure views, so tier rules apply to every answer.</p>
          {([['Dimensions', s.dimensions], ['Facts', s.facts], ['Metrics', s.metrics]] as const).map(([k, v]) => (
            <div key={k} className="mb-3">
              <div className="eyebrow mb-1">{k} · {v.length}</div>
              <div className="flex flex-wrap gap-1">{v.map((x) => <code key={x} className="text-xs">{x}</code>)}</div>
            </div>
          ))}
          <Link href="/preview" className="btn">Ask it as a consumer →</Link>
        </>
      )}
    </section>
  );
}

export default function PackagePage() {
  const [tier, setTier] = useState<Tier>('Basic');
  const { data: c, error } = useAsync(() => data.catalog(), []);
  return (
    <>
      <PageHeader title="Package and publish"
        sub="Pick a tier to see what its share carries, compare masking across tiers on live rows, draft the listing, and check the semantic view that ships with the product."
        powered={['Secure views', 'Dynamic Data Masking', 'Secure Data Sharing', 'AI_COMPLETE', 'Semantic view']}>
        <TierRibbon value={tier} onChange={setTier} />
      </PageHeader>
      {error && <ErrorBox error={error} />}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="space-y-5 min-w-0">
          {c ? <ShareContents c={c} tier={tier} /> : !error && <Skeleton h={420} />}
          <SemanticCard />
        </div>
        <div className="space-y-5 min-w-0">
          <ListingDraftCard tier={tier} share={c?.shares.find((s) => s.tier === tier)?.name ?? `DPP_${tier.toUpperCase()}_SHARE`} />
          <MaskingPreview />
        </div>
      </div>
    </>
  );
}
