'use client';

// Small building blocks shared by every screen.
import { AlertTriangle, FlaskConical, ShieldCheck, X, Zap } from 'lucide-react';
import { createPortal } from 'react-dom';
import type { Provenance } from '@/lib/icr-data';
import { useDialogKeys } from '@/lib/use-dialog-keys';

export const PORT = 'var(--oxblood)';
export const BENCH = 'var(--teal)';
export const pct = (x: number, dp = 2) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(dp)}%`;
export const wpct = (x: number, dp = 1) => `${(x * 100).toFixed(dp)}%`;
export const ppt = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(2)} pp`;
export const musd = (x: number) => (Math.abs(x) >= 1e9 ? `$${(x / 1e9).toFixed(2)}B` : `$${(x / 1e6).toFixed(1)}M`);
export const usd = (x: number) => `$${Math.round(x).toLocaleString('en-US')}`;
export const usd2 = (x: number) => `$${x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const tone = (x: number) => (x > 0.00005 ? 'var(--teal)' : x < -0.00005 ? 'var(--danger)' : 'var(--ink-2)');

export function PageHeader({ eyebrow, title, sub, powered, children }: { eyebrow?: string; title: string; sub: string; powered: string[]; children?: React.ReactNode }) {
  return (
    <div className="fade-up mb-6 flex flex-col xl:flex-row xl:items-end gap-4 justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-1.5">{eyebrow}</div>}
        <h1 className="serif text-[34px] sm:text-[42px] leading-[1.05] mb-2">{title}</h1>
        <p className="text-2 max-w-3xl">{sub}</p>
        <div className="flex flex-wrap gap-1.5 mt-3">
          {powered.map((p) => <span key={p} className="pill pill-line"><Zap className="w-3 h-3" aria-hidden />{p}</span>)}
        </div>
      </div>
      {children && <div className="self-start xl:self-auto shrink-0">{children}</div>}
    </div>
  );
}

export function Kpi({ label, value, note, color }: { label: string; value: string; note?: React.ReactNode; color?: string }) {
  return (
    <div className="card p-4 fade-up">
      <div className="eyebrow mb-1">{label}</div>
      <div className="serif text-[32px] leading-tight tabular" style={color ? { color } : undefined}>{value}</div>
      {note && <div className="text-xs text-2 mt-0.5">{note}</div>}
    </div>
  );
}

export function SourceTag({ p, ai = false }: { p?: Provenance; ai?: boolean }) {
  if (!p) return null;
  if (p.source === 'sample') {
    return <span className="pill pill-brass" title="Recorded from a live run; replayed in Sample mode"><FlaskConical className="w-3 h-3" aria-hidden />{ai ? 'Sample AI response' : 'Sample data'}</span>;
  }
  return <span className="pill pill-teal" title="Measured on this request">Live · {(p.ms / 1000).toFixed(1)}s</span>;
}

export function RowAccessRibbon({ role, visible, name }: { role: string; visible: number; name: string }) {
  return (
    <div className="card fade-up px-4 py-2.5 mb-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]" style={{ borderLeft: '3px solid var(--teal)' }}>
      <span className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--teal)' }}><ShieldCheck className="w-4 h-4" aria-hidden />Row access policy applied</span>
      <span className="text-2">Querying as <code>{role}</code></span>
      <span className="text-2">Clients visible: <b className="tabular" style={{ color: 'var(--ink)' }}>{visible}</b> of 6</span>
      <span className="text-2 min-w-0" style={{ overflowWrap: 'anywhere' }}>{name}</span>
    </div>
  );
}

export function ErrorBox({ error }: { error: string }) {
  return (
    <div role="alert" className="card p-4 flex gap-3 items-start" style={{ borderColor: 'var(--danger)' }}>
      <AlertTriangle className="w-5 h-5 shrink-0" style={{ color: 'var(--danger)' }} aria-hidden />
      <div className="text-sm min-w-0"><div className="font-semibold mb-0.5">Live request failed</div>
        <div className="text-2" style={{ overflowWrap: 'anywhere' }}>{error}</div>
        <div className="muted text-xs mt-1">Nothing is shown in its place. Check that sql/setup.sql ran and .env.local is set, or switch to Sample.</div></div>
    </div>
  );
}

export function Skeleton({ h = 120, className = '' }: { h?: number; className?: string }) {
  return <div className={`skeleton ${className}`} style={{ height: h }} aria-hidden />;
}

export function Section({ title, right, children, className = '' }: { title: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card fade-up p-4 sm:p-5 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="serif text-[21px] leading-tight">{title}</h2>{right}
      </div>
      {children}
    </section>
  );
}

/** Labelled figure for the phone layouts that replace wide tables below md. */
export function Stat({ label, children, color }: { label: string; children: React.ReactNode; color?: string }) {
  return (
    <div className="min-w-0">
      <div className="eyebrow">{label}</div>
      <div className="tabular text-[13px] font-medium" style={color ? { color } : undefined}>{children}</div>
    </div>
  );
}

/** Phone stand-in for a generic result table: one card per row, column names as labels. */
export function StackedRows({ columns, rows, fmt }: { columns: string[]; rows: unknown[][]; fmt: (v: unknown) => string }) {
  return (
    <ul className="grid gap-2 md:hidden">{rows.map((r, i) => (
      <li key={i} className="rounded p-3 grid grid-cols-2 gap-x-3 gap-y-2" style={{ background: 'var(--surface-2)' }}>
        {r.map((v, j) => <Stat key={j} label={columns[j]}><span style={{ overflowWrap: 'anywhere' }}>{fmt(v)}</span></Stat>)}
      </li>
    ))}</ul>
  );
}

/** Right-hand drill-down drawer, portalled to body so the sticky header never covers it. */
export function Drawer({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  useDialogKeys(open, onClose);
  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end" style={{ background: 'rgba(10,14,18,.5)' }} onClick={onClose}>
      <aside role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className="fade-up h-full w-full sm:w-[600px] overflow-y-auto p-5 sm:p-6" style={{ background: 'var(--bg)', borderLeft: '1px solid var(--border)' }}>
        <div className="flex items-start justify-between gap-3 mb-4">
          <h2 className="serif text-3xl leading-tight">{title}</h2>
          <button className="btn !px-2" onClick={onClose} aria-label="Close"><X className="w-4 h-4" /></button>
        </div>
        {children}
      </aside>
    </div>,
    document.body,
  );
}
