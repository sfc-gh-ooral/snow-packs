'use client';

// Remediation queue: every finding with its evidence, accountable owner, and SLA, filterable by use case.
import { ChevronRight, Filter, Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { ProposalDrawer } from '@/components/ProposalDrawer';
import { QUEUES } from '@/components/Shell';
import { ErrorBanner, LoadingState, PageIntro, formatDate, initials } from '@/components/ui';
import { data } from '@/lib/client';
import type { RemediationItem } from '@/lib/types';

function Queue() {
  const router = useRouter();
  const useCase = useSearchParams().get('use_case') ?? undefined;
  const [items, setItems] = useState<RemediationItem[]>();
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<RemediationItem | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { setItems(undefined); data.queue(useCase).then(setItems).catch((e: Error) => setError(e.message)); }, [useCase]);
  const visible = useMemo(() => (items ?? []).filter((item) => `${item.object_name} ${item.evidence} ${item.owner_name}`.toLowerCase().includes(filter.toLowerCase())), [items, filter]);
  const openIdentity = (id: string) => router.push(`/identity/?id=${id}`);

  return (
    <div className="page-enter">
      <PageIntro eyebrow="REMEDIATION QUEUE" title="Turn signals into decisions." description="Review one proposal at a time, keep the evidence visible, and leave a durable decision trail." />
      {error && <ErrorBanner message={error} />}
      <div className="toolbar">
        <div className="queue-tabs">
          <Link href="/queue/" className={!useCase ? 'queue-tab active' : 'queue-tab'}>All work</Link>
          {QUEUES.map((item) => <Link key={item.code} href={`/queue/?use_case=${item.code}`} className={useCase === item.code ? 'queue-tab active' : 'queue-tab'}>{item.label}</Link>)}
        </div>
        <label className="search-field"><Search size={15} /><input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Filter proposals" aria-label="Filter proposals" /></label>
      </div>
      {!items && !error ? <LoadingState /> : (
        <div className="queue-table-wrap">
          <table className="queue-table">
            <thead><tr><th>Proposal</th><th>Evidence</th><th>Accountable owner</th><th>SLA</th><th aria-label="Open" /></tr></thead>
            <tbody>
              {visible.map((item) => (
                <tr key={item.proposal_id} tabIndex={0} onClick={() => setSelected(item)} onKeyDown={(event) => event.key === 'Enter' && setSelected(item)}>
                  <td><div className="proposal-cell"><span className={`severity-dot ${item.severity.toLowerCase()}`} /><div><strong>{item.object_name}</strong><small>{item.use_case_label} · {item.proposal_id}</small></div></div></td>
                  <td><span className="evidence-preview">{item.evidence}</span></td>
                  <td><button className="person-link" onClick={(event) => { event.stopPropagation(); if (item.identity_id) openIdentity(item.identity_id); }} disabled={!item.identity_id}><span className="mini-avatar">{initials(item.owner_name)}</span>{item.owner_name}</button></td>
                  <td><span className={`sla-tag ${item.sla_state.toLowerCase()}`}>{item.status !== 'OPEN' ? item.status.toLowerCase() : `${item.sla_state === 'OVERDUE' ? 'Overdue' : 'Due'} · ${formatDate(item.sla_due_on)}`}</span></td>
                  <td><ChevronRight size={17} className="row-chevron" /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {visible.length === 0 && <div className="empty-state"><Filter size={21} /><strong>No proposals match that filter.</strong><span>Try another signal or clear the search.</span></div>}
        </div>
      )}
      {selected && <ProposalDrawer item={selected} onClose={() => setSelected(null)} onDecided={(updated) => setItems((rows) => rows?.map((row) => (row.proposal_id === updated.proposal_id ? updated : row)))} onOpenIdentity={openIdentity} />}
    </div>
  );
}

export default function QueuePage() {
  return <Suspense fallback={<LoadingState />}><Queue /></Suspense>;
}
