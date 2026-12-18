'use client';

// Proposal detail: evidence, current versus proposed value, accountable owner, and the human decision.
import { ArrowUpRight, Check, ChevronRight, X } from 'lucide-react';
import { useState } from 'react';
import { data } from '@/lib/client';
import { Overlay } from './Overlay';
import type { DecisionType, RemediationItem } from '@/lib/types';
import { ErrorBanner, formatDate, initials } from './ui';

export function ProposalDrawer({ item, onClose, onDecided, onOpenIdentity }: { item: RemediationItem; onClose: () => void; onDecided: (item: RemediationItem) => void; onOpenIdentity: (id: string) => void }) {
  const [editValue, setEditValue] = useState(item.proposed_value);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [current, setCurrent] = useState(item);
  const edited = editValue !== current.proposed_value;

  const decide = async (decision: DecisionType) => {
    setBusy(true);
    setError('');
    try {
      const result = await data.decide({ proposal_id: current.proposal_id, decision, final_value: decision === 'EDIT' ? editValue : undefined, comment: comment || undefined, request_id: crypto.randomUUID(), expected_status: 'OPEN' });
      setCurrent(result.item);
      onDecided(result.item);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const open = current.status === 'OPEN';
  return (
    <Overlay layerClass="drawer-layer" panelClass="proposal-drawer" labelledBy="proposal-title" onClose={onClose}>
        <div className="drawer-header">
          <div><span className="eyebrow">PROPOSAL {current.proposal_id}</span><h2 id="proposal-title">{current.object_name}</h2></div>
          <button className="icon-button" onClick={onClose} aria-label="Close proposal"><X size={18} /></button>
        </div>
        <div className="drawer-scroll">
          {error && <ErrorBanner message={error} onDismiss={() => setError('')} />}
          <div className="drawer-tags">
            <span className={`risk-chip ${current.severity.toLowerCase()}`}>{current.severity}</span>
            <span className={`sla-tag ${current.sla_state.toLowerCase()}`}>{current.sla_state} · {formatDate(current.sla_due_on)}</span>
            {!open && <span className="risk-chip low">{current.status}</span>}
          </div>
          <section className="drawer-section">
            <span className="eyebrow">WHY THIS IS HERE</span>
            <p className="evidence-copy">{current.evidence}</p>
            <div className="confidence"><span>Confidence</span><strong>{Math.round(current.confidence * 100)}%</strong><span className="confidence-track"><span style={{ width: `${current.confidence * 100}%` }} /></span></div>
          </section>
          <section className="value-compare">
            <div><span className="eyebrow">CURRENT</span><strong>{current.current_value}</strong></div>
            <ArrowUpRight size={19} />
            <div className="proposed"><span className="eyebrow">{open ? 'PROPOSED' : 'FINAL'}</span><strong>{open ? current.proposed_value : current.final_value ?? current.proposed_value}</strong></div>
          </section>
          <section className="drawer-section">
            <span className="eyebrow">ACCOUNTABILITY</span>
            <button className="drawer-person" onClick={() => current.identity_id && onOpenIdentity(current.identity_id)} disabled={!current.identity_id}>
              <span className="mini-avatar">{initials(current.owner_name)}</span>
              <span><strong>{current.owner_name}</strong><small>Accountable owner</small></span>
              <ChevronRight size={15} />
            </button>
          </section>
          {open && (
            <section className="drawer-section">
              <label className="field-label" htmlFor="proposed-value">Final value <span>change it to edit the proposal</span></label>
              <input id="proposed-value" className="drawer-input" value={editValue} onChange={(event) => setEditValue(event.target.value)} />
              <label className="field-label" htmlFor="decision-comment">Reviewer note <span>optional</span></label>
              <textarea id="decision-comment" className="drawer-input comment-input" value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Add context for the next reviewer" />
            </section>
          )}
        </div>
        <div className="drawer-actions">
          <button className="secondary-button" disabled={busy || !open} onClick={() => decide('REJECT')}>Reject</button>
          <button className="secondary-button" disabled={busy || !open} onClick={() => decide('ESCALATE')}>Escalate</button>
          <button className="primary-button" disabled={busy || !open} onClick={() => decide(edited ? 'EDIT' : 'ACCEPT')}>
            {open ? <><Check size={16} /> {edited ? 'Save edited decision' : 'Accept proposal'}</> : 'Decision recorded'}
          </button>
        </div>
    </Overlay>
  );
}
