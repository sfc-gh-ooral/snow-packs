'use client';

// Decision log: the human review trail. Sample decisions last for the session; Live decisions are
// rows in AUDIT.REMEDIATION_DECISIONS, recorded as the signed-in Snowflake user.
import { Check, FileCheck2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ErrorBanner, LoadingState, PageIntro } from '@/components/ui';
import { data } from '@/lib/client';
import type { DecisionRecord } from '@/lib/types';

export default function DecisionsPage() {
  const [decisions, setDecisions] = useState<DecisionRecord[]>();
  const [error, setError] = useState('');
  useEffect(() => { data.decisions().then(setDecisions).catch((e: Error) => setError(e.message)); }, []);
  return (
    <div className="page-enter">
      <PageIntro eyebrow="DECISION LOG" title="Evidence of human judgment." description="Sample decisions last for this session. Live decisions are written to the governed audit table." />
      {error && <ErrorBanner message={error} />}
      {!decisions && !error ? <LoadingState /> : (
        <div className="decision-list">
          {decisions?.length ? decisions.map((decision) => (
            <div className="decision-item" key={decision.decision_id}>
              <span className={`decision-icon ${decision.decision.toLowerCase()}`}><Check size={16} /></span>
              <div><strong>{decision.decision} · {decision.proposal_id}</strong><small>{decision.comment || 'No comment added'} · {decision.decided_by}</small></div>
              <time>{new Date(decision.decided_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
            </div>
          )) : <div className="empty-state"><FileCheck2 size={21} /><strong>No decisions yet.</strong><span>Open a proposal from the work queue to record the first review.</span></div>}
        </div>
      )}
    </div>
  );
}
