'use client';

// Small building blocks shared by every screen.
import { AlertTriangle, FlaskConical, Zap, X } from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useDialogKeys } from '@/lib/use-dialog-keys';
import type { Provenance, Tier } from '@/lib/dpp-data';
import { TIERS } from '@/lib/dpp-data';

export const TIER_PILL: Record<Tier, string> = { Basic: 'pill-slate', Standard: 'pill-jade', Premium: 'pill-copper' };
export const TIER_COLOR: Record<Tier, string> = { Basic: 'var(--slate)', Standard: 'var(--jade)', Premium: 'var(--copper)' };

export const fmt = (n: number) => n.toLocaleString('en-US');
export const usd = (n: number) => (Math.abs(n) >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${Math.round(n / 1000)}k`);

export function TierPill({ tier }: { tier: Tier }) {
  return <span className={`pill ${TIER_PILL[tier]}`}>{tier}</span>;
}

/** The recurring tier switch (Basic / Standard / Premium). */
export function TierRibbon({ value, onChange, label = 'Tier' }: { value: Tier; onChange: (t: Tier) => void; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {TIERS.map((t) => (
        <button key={t} role="radio" aria-checked={value === t} className={`tier-chip t-${t}`} onClick={() => onChange(t)}>
          <span className="w-2 h-2 rounded-full" style={{ background: value === t ? 'currentColor' : TIER_COLOR[t] }} aria-hidden />{t}
        </button>
      ))}
    </div>
  );
}

export function PageHeader({ title, sub, powered, children }: { title: string; sub: string; powered: string[]; children?: React.ReactNode }) {
  return (
    <div className="fade-up mb-6 flex flex-col lg:flex-row lg:items-end gap-4 justify-between">
      <div className="min-w-0">
        <h1 className="serif text-4xl sm:text-[44px] leading-none mb-2">{title}</h1>
        <p className="text-2 max-w-2xl">{sub}</p>
        <div className="flex flex-wrap gap-1.5 mt-3">
          {powered.map((p) => <span key={p} className="pill pill-line"><Zap className="w-3 h-3" aria-hidden />{p}</span>)}
        </div>
      </div>
      {children}
    </div>
  );
}

export function Kpi({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: 'copper' | 'danger' | 'jade' }) {
  return (
    <div className="card p-4 fade-up">
      <div className="eyebrow mb-1">{label}</div>
      <div className="serif text-[34px] leading-tight tabular" style={tone ? { color: `var(--${tone})` } : undefined}>{value}</div>
      {note && <div className="text-xs text-2 mt-0.5">{note}</div>}
    </div>
  );
}

export function SourceTag({ p, ai = false }: { p?: Provenance; ai?: boolean }) {
  if (!p) return null;
  if (p.source === 'sample') {
    return <span className="pill pill-copper" title="Recorded from a live run; replayed in Sample mode"><FlaskConical className="w-3 h-3" aria-hidden />{ai ? 'Sample AI response' : 'Sample data'}</span>;
  }
  return <span className="pill pill-jade" title="Measured on this request">Live · {(p.ms / 1000).toFixed(1)}s</span>;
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

export function Masked() {
  return <span className="masked" title="Masked by a Dynamic Data Masking policy for this tier">masked</span>;
}

/** Right-hand drill-down drawer, portalled to body so the sticky header never covers it. */
export function Drawer({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  useDialogKeys(open, onClose);
  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end" style={{ background: 'rgba(10,14,12,.45)' }} onClick={onClose}>
      <aside role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className="fade-up h-full w-full sm:w-[560px] overflow-y-auto p-5 sm:p-6" style={{ background: 'var(--bg)', borderLeft: '1px solid var(--border)' }}>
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
