'use client';

import { ChevronDown, FileText, Send } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Reasoning } from '@/components/Reasoning';
import { Ledger, Markdown, SampleAi } from '@/components/ui';
import { data } from '@/lib/client';
import { SUGGESTED } from '@/lib/questions';
import type { AskAnswer } from '@/lib/types';

type Turn = { q: string; a?: AskAnswer; error?: string };

function Answer({ a }: { a: AskAnswer }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SampleAi p={a} />
        {a.tools.map((t) => <span key={t} className="badge">{t}</span>)}
      </div>
      <Markdown text={a.text} />
      {a.columns && a.rows && a.rows.length > 0 && (<>
        <ul className="md:hidden space-y-2">{a.rows.map((r, i) => (
          <li key={i} className="p-3 text-sm" style={{ border: '1px solid var(--rule)' }}>
            <dl className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-x-3 gap-y-1">{a.columns!.map((c, j) => (
              <div key={c} className="contents"><dt className="smallcaps pt-0.5">{c.replace(/_/g, ' ')}</dt><dd className={typeof r[j] === 'string' && /^-?\d/.test(String(r[j])) ? 'mono' : ''} style={{ overflowWrap: 'anywhere' }}>{r[j] ?? '—'}</dd></div>
            ))}</dl>
          </li>
        ))}</ul>
        <div className="scroll-x hidden md:block" style={{ border: '1px solid var(--rule)' }}>
          <table className="tbl min-w-[480px]">
            <thead><tr>{a.columns.map((c) => <th key={c}>{c.replace(/_/g, ' ')}</th>)}</tr></thead>
            <tbody>{a.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={typeof v === 'string' && /^-?\d/.test(v) ? 'num' : 'text-xs'}>{v ?? '—'}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </>)}
      {a.citations.length > 0 && (
        <div>
          <div className="smallcaps mb-1.5">Sources</div>
          <ul className="flex flex-wrap gap-2">
            {a.citations.map((c) => (
              <li key={c.file}><Link href={`/documents/?file=${c.file}`} className="badge !border-solid hover:!border-[var(--brass)] no-underline"><FileText className="w-3 h-3" aria-hidden /><span className="mono">{c.file}</span>{c.title && <span className="hidden sm:inline">· {c.title}</span>}</Link></li>
            ))}
          </ul>
        </div>
      )}
      {a.sql && (
        <div>
          <button className="text-xs inline-flex items-center gap-1 muted" onClick={() => setOpen(!open)} aria-expanded={open}><ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />SQL from Cortex Analyst</button>
          {open && <pre className="text-[11px] p-3 mt-2 overflow-x-auto mono" style={{ background: 'var(--surface-2)' }}>{a.sql}</pre>}
        </div>
      )}
    </div>
  );
}

export default function AskPage() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [q, setQ] = useState('');
  const busy = turns.some((t) => !t.a && !t.error);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [turns]);

  const ask = async (question: string) => {
    const text = question.trim();
    if (!text || busy) return;
    setQ('');
    setTurns((t) => [...t, { q: text }]);
    try {
      const a = await data.ask(text);
      setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, a } : x)));
    } catch (e) {
      setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, error: e instanceof Error ? e.message : String(e) } : x)));
    }
  };

  return (
    <div className="space-y-6 max-w-[980px]">
      <div>
        <h1 className="serif text-[28px] leading-tight">Ask the deal room</h1>
        <p className="text-sm muted">A Cortex Agent answers from fund and KPI tables (Cortex Analyst on the DEAL_ROOM_SV semantic view) and from every document (Cortex Search), and cites the files it used.</p>
      </div>
      {turns.length === 0 && (
        <Ledger title="Try a question" sub="Each one draws on both tables and documents">
          <div className="grid sm:grid-cols-2 gap-2">
            {SUGGESTED.map((s) => <button key={s} className="ledger text-left text-sm p-3 hover:border-[var(--brass)]" onClick={() => ask(s)}>{s}</button>)}
          </div>
        </Ledger>
      )}
      <div className="space-y-5">
        {turns.map((t, i) => (
          <div key={i} className="space-y-3 fade-up">
            <div className="flex justify-end"><div className="max-w-[85%] px-4 py-2.5 text-sm" style={{ background: 'var(--ink)', color: 'var(--paper)' }}>{t.q}</div></div>
            <section className="ledger p-4">
              {t.a ? <Answer a={t.a} /> : t.error ? <p className="text-sm" role="alert" style={{ color: 'var(--breach)' }}>{t.error}</p> : <Reasoning kind="ask" />}
            </section>
          </div>
        ))}
        <div ref={end} />
      </div>
      {turns.length > 0 && !busy && (
        <div className="flex flex-wrap gap-2">{SUGGESTED.filter((s) => !turns.some((t) => t.q === s)).map((s) => <button key={s} className="pill pill-neutral !py-1 !font-medium !tracking-normal !whitespace-normal text-left" onClick={() => ask(s)}>{s}</button>)}</div>
      )}
      <form className="ledger flex items-center gap-2 p-2 sticky bottom-3" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <label className="sr-only" htmlFor="q">Question</label>
        <input id="q" value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} placeholder="Ask about funds, holdings, covenants, deals or documents" className="flex-1 min-w-0 bg-transparent px-2 py-1.5 text-sm outline-none" />
        <button className="btn btn-primary" disabled={busy || !q.trim()}><Send className="w-4 h-4" aria-hidden /><span className="hidden sm:inline">Ask</span></button>
      </form>
    </div>
  );
}
