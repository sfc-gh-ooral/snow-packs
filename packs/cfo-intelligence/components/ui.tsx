'use client';

// Small shared pieces: money formatting, the variance bar, KPI tiles, cards and states.
import { AlertTriangle } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Source } from '@/lib/types';

/** $12.3M style, with an optional explicit sign. */
export function usd(v: number, signed = false, digits = 1): string {
  if (Math.abs(v) < 0.5 * 10 ** (6 - digits)) v = 0; // no signed zeros such as −$0.0M
  const s = `$${(Math.abs(v) / 1e6).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}M`;
  if (signed) return v === 0 ? s : `${v < 0 ? '−' : '+'}${s}`;
  return v < 0 ? `−${s}` : s;
}
export const pct = (v: number, digits = 1) => `${(v * 100).toFixed(digits)}%`;
export const tone = (v: number) => (v >= 0 ? 'fav' : 'unfav');
export const monthLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });

/** Actual against a plan tick. Width is relative to `scale` (the largest magnitude in the group). */
export function VarBar({ actual, plan, scale, favorable }: { actual: number; plan: number; scale: number; favorable: boolean }) {
  const a = Math.min(100, (Math.abs(actual) / (scale || 1)) * 100);
  const p = Math.min(100, (Math.abs(plan) / (scale || 1)) * 100);
  return (
    <div className="varbar" aria-hidden>
      <span className={`varbar-fill ${favorable ? 'fav' : 'unfav'}`} style={{ width: `${a}%` }} />
      <span className="varbar-plan" style={{ left: `${p}%` }} />
    </div>
  );
}

export function Kpi({ label, value, sub, delta, deltaLabel, children }: {
  label: string; value: string; sub?: string; delta?: number; deltaLabel?: string; children?: ReactNode }) {
  return (
    <div className="kpi">
      <div className="eyebrow">{label}</div>
      <div className="kpi-value num">{value}</div>
      {delta !== undefined && (
        <div className={`text-xs font-semibold num ${tone(delta)}`}>{usd(delta, true)} <span className="text-3 font-normal">{deltaLabel ?? 'vs budget'}</span></div>
      )}
      {sub && <div className="text-xs text-3 mt-0.5">{sub}</div>}
      {children}
    </div>
  );
}

export function Card({ title, eyebrow, right, children, className = '' }: {
  title?: ReactNode; eyebrow?: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || right) && (
        <header className="flex flex-wrap items-start justify-between gap-2 px-4 pt-4 pb-2">
          <div className="min-w-0">
            {eyebrow && <div className="eyebrow mb-0.5">{eyebrow}</div>}
            {title && <h2 className="text-[15px] font-semibold leading-snug">{title}</h2>}
          </div>
          {right}
        </header>
      )}
      <div className="px-4 pb-4">{children}</div>
    </section>
  );
}

export type PhoneRow = { key: string; title: ReactNode; sub?: ReactNode; total?: boolean; cells: [label: string, value: ReactNode, className?: string][] };

/** Phone layout for a wide table (below `md`): one block per row, so no figure sits behind horizontal scroll. */
export function PhoneRows({ rows }: { rows: PhoneRow[] }) {
  return (
    <ul className="phone-rows md:hidden">
      {rows.map((r) => (
        <li key={r.key} className={r.total ? 'is-total' : ''}>
          <div className="text-sm font-semibold">{r.title}</div>
          {r.sub && <div className="text-xs text-3">{r.sub}</div>}
          <dl className="phone-cells">
            {r.cells.map(([k, v, cls]) => <div key={k}><dt>{k}</dt><dd className={`num ${cls ?? ''}`}>{v}</dd></div>)}
          </dl>
        </li>))}
    </ul>
  );
}

export function Badge({ children, kind = 'plain' }: { children: ReactNode; kind?: 'plain' | 'fav' | 'unfav' | 'sample' | 'power' }) {
  return <span className={`badge badge-${kind}`}>{children}</span>;
}

export function SourceNote({ source, latencyMs }: { source: Source; latencyMs?: number }) {
  if (source === 'live') return <Badge kind="fav">Live from Snowflake{latencyMs !== undefined ? ` · ${(latencyMs / 1000).toFixed(1)}s` : ''}</Badge>;
  if (source === 'sample') return <Badge kind="sample">Sample AI response</Badge>;
  return <Badge kind="sample">Sample data (captured from a live run)</Badge>;
}

export function Skeleton({ h = 120 }: { h?: number }) {
  return <div className="skeleton" style={{ height: h }} aria-label="Loading" />;
}

export function ErrorBox({ error }: { error: string }) {
  return (
    <div className="card p-4 flex gap-3 items-start" role="alert">
      <AlertTriangle className="w-5 h-5 shrink-0 unfav" aria-hidden />
      <div className="text-sm"><div className="font-semibold mb-1">Couldn’t load this from Snowflake</div><div className="text-2">{error}</div></div>
    </div>
  );
}

export function PageHead({ title, lede, right }: { title: string; lede: string; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
      <div className="min-w-0 max-w-3xl">
        <h1 className="page-title">{title}</h1>
        <p className="text-sm text-2 mt-1">{lede}</p>
      </div>
      {right}
    </div>
  );
}
