'use client';

import { AlertTriangle, CircleCheck, Database, FlaskConical } from 'lucide-react';
import type { Provenance } from '@/lib/types';

export const musd = (x: number | null | undefined, d = 1) => (x === null || x === undefined ? '—' : `$${x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}M`);
export const pct = (x: number | null | undefined, d = 1, sign = false) => (x === null || x === undefined ? '—' : `${sign && x > 0 ? '+' : ''}${x.toFixed(d)}%`);
export const times = (x: number | null | undefined) => (x === null || x === undefined ? '—' : `${x.toFixed(2)}x`);
export const qLabel = (q: string) => (/^\d{4}Q\d$/.test(q) ? `Q${q[5]} ${q.slice(0, 4)}` : q);

export function Ledger({ title, sub, right, children, className = '' }: { title: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`ledger ${className}`}>
      <div className="ledger-head">
        <div className="min-w-0"><h2 className="serif text-[17px]">{title}</h2>{sub && <p className="text-xs muted mt-0.5">{sub}</p>}</div>
        {right && <div className="flex items-center gap-2 flex-wrap">{right}</div>}
      </div>
      <div className="ledger-body">{children}</div>
    </section>
  );
}

export function Stat({ label, value, note, tone }: { label: string; value: React.ReactNode; note?: React.ReactNode; tone?: 'breach' | 'watch' | 'ok' }) {
  return (
    <div className="ledger px-4 py-3">
      <div className="smallcaps">{label}</div>
      <div className="mono text-[22px] mt-1 leading-tight" style={tone ? { color: `var(--${tone})` } : undefined}>{value}</div>
      {note && <div className="text-xs muted mt-1">{note}</div>}
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const tone = status === 'BREACH' || status === 'MISSED TWICE' ? 'breach' : status === 'WATCH' || status === 'MISSED ONCE' ? 'watch' : 'ok';
  return <span className={`pill pill-${tone}`}>{tone === 'ok' ? <CircleCheck className="w-3 h-3" aria-hidden /> : <AlertTriangle className="w-3 h-3" aria-hidden />}{status}</span>;
}

export function SourceBadge({ p, what }: { p?: Provenance; what: string }) {
  if (!p) return null;
  return p.source === 'snowflake'
    ? <span className="badge"><Database className="w-3 h-3" aria-hidden />{what}{p.latencyMs !== undefined && ` · ${(p.latencyMs / 1000).toFixed(1)}s`}</span>
    : <span className="badge"><FlaskConical className="w-3 h-3" aria-hidden />Sample data · {what}</span>;
}

export function SampleAi({ p }: { p?: Provenance }) {
  if (!p) return null;
  return p.source === 'mock'
    ? <span className="sample-label"><FlaskConical className="w-3 h-3" aria-hidden />Sample AI response</span>
    : <span className="pill pill-ok">Live · {((p.latencyMs ?? 0) / 1000).toFixed(1)}s</span>;
}

export function Skeleton({ lines = 4 }: { lines?: number }) {
  return <div className="space-y-3" aria-hidden>{Array.from({ length: lines }, (_, i) => <div key={i} className="skeleton" style={{ width: `${92 - ((i * 17) % 40)}%` }} />)}</div>;
}

export function ErrorNote({ error }: { error: string }) {
  return (
    <div className="ledger p-4 text-sm" role="alert" style={{ borderColor: 'var(--breach)' }}>
      <div className="font-semibold mb-1" style={{ color: 'var(--breach)' }}>Couldn’t load this from Snowflake</div>
      <div className="text-2 break-words">{error}</div>
      <div className="muted text-xs mt-2">Live mode never falls back to sample data. Switch to Sample in the header, or check the setup steps in the README.</div>
    </div>
  );
}

// Minimal Markdown for agent answers: paragraphs, bullet and numbered lists, **bold**, `code`.
// Lists are grouped line by line, so a bold heading line followed by bullets renders as a heading and a list.
export function Markdown({ text }: { text: string }) {
  const inline = (s: string, k: string) => s.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) =>
    part.startsWith('**') ? <strong key={`${k}${i}`}>{part.slice(2, -2)}</strong> : part.startsWith('`') ? <code key={`${k}${i}`}>{part.slice(1, -1)}</code> : part);
  const out: React.ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let para: string[] = [];
  const flushPara = () => { if (para.length) out.push(<p key={out.length}>{para.map((l, j) => <span key={j}>{j > 0 && <br />}{inline(l, `${out.length}-${j}`)}</span>)}</p>); para = []; };
  const flushList = () => {
    if (!list) return;
    const items = list.items.map((l, j) => <li key={j}>{inline(l, `${out.length}-${j}`)}</li>);
    out.push(list.ordered ? <ol key={out.length}>{items}</ol> : <ul key={out.length}>{items}</ul>);
    list = null;
  };
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    const bullet = /^[-*] (.*)/.exec(line), num = /^\d+\. (.*)/.exec(line);
    if (!line) { flushPara(); flushList(); continue; }
    if (bullet || num) {
      flushPara();
      const ordered = !!num;
      if (list && list.ordered !== ordered) flushList();
      if (!list) list = { ordered, items: [] };
      list.items.push((bullet ?? num)![1]);
      continue;
    }
    flushList();
    para.push(line.replace(/^#+\s*/, ''));
  }
  flushPara(); flushList();
  return <div className="md text-sm">{out}</div>;
}
