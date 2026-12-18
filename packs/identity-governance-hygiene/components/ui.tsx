'use client';

// Small shared pieces: page intro, rows, states, and the provenance badges every AI surface uses.
import { AlertTriangle, ChevronRight, Clock3, X } from 'lucide-react';
import type { ReactNode } from 'react';
import type { RemediationItem } from '@/lib/types';

export function formatDate(value: string) {
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`));
}

export const initials = (name: string) => name.split(' ').map((part) => part[0]).join('');

export function PageIntro({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-intro"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{action && <div className="intro-action">{action}</div>}</div>;
}

export function ProposalRow({ item, onClick }: { item: RemediationItem; onClick: () => void }) {
  return <button className="proposal-row" onClick={onClick}><span className={`severity-dot ${item.severity.toLowerCase()}`} /><span className="proposal-row-main"><strong>{item.object_name}</strong><small>{item.use_case_label} · {item.evidence}</small></span><span className={`sla-tag ${item.sla_state.toLowerCase()}`}>{item.status !== 'OPEN' ? item.status.toLowerCase() : item.sla_state === 'OVERDUE' ? 'Overdue' : 'Due'}</span><ChevronRight size={16} /></button>;
}

export function LoadingState() {
  return <div className="loading-state"><div className="loading-orbit" /><span>Loading governance signals</span><small>Reconciling evidence, access and decision state</small></div>;
}

/** Live failures are shown, never replaced with sample data. */
export function ErrorBanner({ message, onDismiss }: { message: string; onDismiss?: () => void }) {
  return <div className="error-banner" role="alert"><AlertTriangle size={17} /><span>{message}</span>{onDismiss && <button onClick={onDismiss} aria-label="Dismiss error"><X size={15} /></button>}</div>;
}

export function PoweredBy({ children }: { children: ReactNode }) {
  return <small>Powered by {children}</small>;
}

export function SourceBadge({ live, role, latencyMs }: { live: boolean; role?: string | null; latencyMs?: number | null }) {
  return live
    ? <span className="answer-label live"><Clock3 size={14} /> LIVE · {role} · {latencyMs?.toLocaleString()} ms</span>
    : <span className="answer-label sample">SAMPLE DATA</span>;
}
