'use client';

import { Code2, Lock, MessageSquare, Send } from 'lucide-react';
import { useState } from 'react';
import { Reasoning } from '@/components/Reasoning';
import { ErrorBox, Masked, PageHeader, SourceTag, TIER_COLOR, TierPill, TierRibbon } from '@/components/ui';
import { data } from '@/lib/client';
import type { AskAnswer, Cell, Tier } from '@/lib/dpp-data';
import { TIERS } from '@/lib/dpp-data';
import { HOSTED_EXAMPLE } from '@/lib/hosted';
import { QUESTIONS } from '@/lib/questions';

function fmtCell(v: Cell) {
  if (v == null) return <Masked />;
  if (typeof v === 'number') return <span className="tabular">{v.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>;
  return String(v);
}

function Answer({ a, onTier }: { a: AskAnswer; onTier: (t: Tier) => void }) {
  const [sql, setSql] = useState(false);
  return (
    <div className="fade-up space-y-4">
      <div className="flex flex-wrap items-center gap-2"><TierPill tier={a.tier} /><SourceTag p={a.provenance} ai />
        {a.emptyColumns.length > 0 && <span className="pill pill-danger"><Lock className="w-3 h-3" aria-hidden />{a.emptyColumns.length} column{a.emptyColumns.length > 1 ? 's' : ''} masked for this tier</span>}
      </div>
      <div className="md text-[15px] leading-relaxed">{a.text.split('\n').filter(Boolean).map((p, i) => <p key={i}>{p.replace(/\*\*/g, '')}</p>)}</div>
      {a.table && a.table.rows.length > 0 && (
        <div className="scroll-x rounded-lg border" style={{ borderColor: 'var(--border)' }}>
          <table className="tbl">
            <thead><tr>{a.table.columns.map((c) => <th key={c}>{c.toLowerCase()}</th>)}</tr></thead>
            <tbody>{a.table.rows.slice(0, 15).map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className="whitespace-nowrap">{fmtCell(v)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
      {a.sql && (
        <div>
          <button className="btn" onClick={() => setSql((v) => !v)} aria-expanded={sql}><Code2 className="w-4 h-4" aria-hidden />{sql ? 'Hide' : 'Show'} SQL from Cortex Analyst</button>
          {sql && <pre className="inset p-3 mt-2 text-[11.5px] overflow-x-auto" style={{ fontFamily: 'var(--font-mono)' }}>{a.sql}</pre>}
        </div>
      )}
      <div className="border-t pt-3 flex flex-wrap items-center gap-2 text-sm" style={{ borderColor: 'var(--border)' }}>
        <span className="text-2">Same question as</span>
        {TIERS.filter((t) => t !== a.tier).map((t) => (
          <button key={t} className="btn" onClick={() => onTier(t)} style={{ color: TIER_COLOR[t] }}>{t}</button>
        ))}
      </div>
    </div>
  );
}

export default function PreviewPage() {
  const [tier, setTier] = useState<Tier>('Basic');
  const [q, setQ] = useState('');
  const [cur, setCur] = useState<{ tier: Tier; question: string } | null>(null);
  const [answers, setAnswers] = useState<Record<string, AskAnswer>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ask = async (t: Tier, question: string) => {
    const key = `${t}|${question}`;
    setTier(t); setCur({ tier: t, question }); setError(null);
    if (answers[key]) return;
    setBusy(key);
    try {
      const a = await data.ask(t, question);
      setAnswers((m) => ({ ...m, [key]: a }));
    } catch (e) { setError(String((e as Error).message ?? e)); } finally { setBusy(null); }
  };
  const key = cur ? `${cur.tier}|${cur.question}` : '';
  const answer = answers[key];

  return (
    <>
      <PageHeader title="Consumer preview"
        sub="Ask the product what a subscriber would ask, as a Basic, Standard or Premium subscriber. The agent queries the shared secure views in place; nothing is copied."
        powered={['Cortex Agents', 'Cortex Analyst', 'Semantic view', 'Dynamic Data Masking']}>
        <TierRibbon value={tier} onChange={(t) => { setTier(t); if (cur) void ask(t, cur.question); }} label="View as" />
      </PageHeader>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
        <section className="card p-5 h-fit" aria-labelledby="q-h">
          <h2 id="q-h" className="serif text-2xl mb-1">Suggested questions</h2>
          <p className="text-xs text-2 mb-3">Asked as <code>DPP_{tier.toUpperCase()}_CONSUMER</code>, which holds only the <code>{tier.toUpperCase()}_TIER</code> database role, as a mounted share would grant.</p>
          <ul className="space-y-2">
            {QUESTIONS.map((s) => (
              <li key={s}>
                <button onClick={() => ask(tier, s)} disabled={!!busy}
                  className="w-full text-left text-sm inset px-3 py-2.5 hover:outline hover:outline-1 flex gap-2"
                  style={cur?.question === s ? { outline: `2px solid ${TIER_COLOR[tier]}` } : undefined}>
                  <MessageSquare className="w-4 h-4 shrink-0 mt-0.5" style={{ color: TIER_COLOR[tier] }} aria-hidden />{s}
                </button>
              </li>
            ))}
          </ul>
          <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) void ask(tier, q.trim()); }}>
            <label htmlFor="q" className="sr-only">Your question</label>
            <input id="q" value={q} onChange={(e) => setQ(e.target.value)} maxLength={400} disabled={!!busy}
              placeholder={HOSTED_EXAMPLE ? 'Live mode answers any question' : 'Ask your own question'}
              className="flex-1 min-w-0 rounded-lg border px-3 py-2 text-sm" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }} />
            <button className="btn btn-primary !px-3" disabled={!!busy || !q.trim()} aria-label="Ask"><Send className="w-4 h-4" /></button>
          </form>
        </section>

        <section className="card p-5 min-h-[420px]" aria-live="polite">
          {!cur && (
            <div className="h-full flex flex-col items-center justify-center text-center py-16 text-2">
              <MessageSquare className="w-8 h-8 mb-3" style={{ color: 'var(--jade)' }} aria-hidden />
              <div className="serif text-2xl text-[var(--ink)] mb-1">Pick a question</div>
              <p className="text-sm max-w-sm">Try the carbon intensity question as Basic, then as Premium, to see how the tier changes the answer.</p>
            </div>
          )}
          {cur && (
            <>
              <div className="eyebrow mb-1">Question</div>
              <div className="serif text-[26px] leading-tight mb-4">{cur.question}</div>
              {error && <ErrorBox error={error} />}
              {busy === key && <Reasoning kind="ask" tier={cur.tier} />}
              {answer && <Answer a={answer} onTier={(t) => ask(t, cur.question)} />}
            </>
          )}
        </section>
      </div>
    </>
  );
}
