'use client';

// Control room: open remediation, critical work, the signal mix per use case, and the first decisions to make.
import { ArrowUpRight, Check, ChevronRight, Clock3, KeyRound, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ProposalDrawer } from '@/components/ProposalDrawer';
import { ErrorBanner, LoadingState, PageIntro, ProposalRow, formatDate } from '@/components/ui';
import { data } from '@/lib/client';
import type { Overview, RemediationItem } from '@/lib/types';

export default function OverviewPage() {
  const router = useRouter();
  const [overview, setOverview] = useState<Overview>();
  const [queue, setQueue] = useState<RemediationItem[]>([]);
  const [selected, setSelected] = useState<RemediationItem | null>(null);
  const [error, setError] = useState('');
  const load = () => Promise.all([data.overview(), data.queue()]).then(([o, q]) => { setOverview(o); setQueue(q.filter((item) => item.status === 'OPEN')); }).catch((e: Error) => setError(e.message));
  useEffect(() => { load(); }, []);

  if (error && !overview) return <ErrorBanner message={error} />;
  if (!overview) return <LoadingState />;
  const most = Math.max(...overview.use_cases.map((row) => row.findings), 1);
  return (
    <div className="page-enter">
      <PageIntro eyebrow="CONTROL ROOM" title="Identity hygiene, made accountable." description="A governed view of access quality, authentication posture, and the work that needs a human decision."
        action={<Link className="primary-button" href="/queue/">Open work queue <ArrowUpRight size={16} /></Link>} />
      <section className="hero-grid">
        <div className="hero-stat">
          <div className="stat-kicker"><span className="signal-dot" />Open remediation</div>
          <div className="hero-number">{overview.open_findings.toString().padStart(2, '0')}</div>
          <p>proposals waiting for an accountable review</p>
          <div className="hero-foot"><span>{overview.critical_findings} critical signal{overview.critical_findings === 1 ? '' : 's'}</span><span>as of {formatDate(overview.mode.as_of_date)}</span></div>
        </div>
        <div className="signal-panel">
          <div className="panel-heading"><div><span className="eyebrow">SIGNAL MIX</span><h2>Where hygiene is asking for attention</h2></div><Link className="text-button" href="/queue/">View all <ChevronRight size={15} /></Link></div>
          <div className="signal-bars">
            {overview.use_cases.map((item) => (
              <Link className="signal-row" key={item.use_case} href={`/queue/?use_case=${item.use_case}`}>
                <span className="signal-name">{item.label}</span>
                <span className="bar-track"><span className={`bar-fill ${item.findings ? 'filled' : ''}`} style={{ width: `${Math.max((item.findings / most) * 100, 4)}%` }} /></span>
                <strong>{item.findings}</strong>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section className="overview-lower">
        <div className="section-block">
          <div className="section-heading"><div><span className="eyebrow">PRIORITY REVIEW</span><h2>First decisions to make</h2></div><span className="muted-label">{queue.length} open</span></div>
          <div className="priority-list">{queue.slice(0, 4).map((item) => <ProposalRow key={item.proposal_id} item={item} onClick={() => setSelected(item)} />)}</div>
        </div>
        <div className="posture-panel">
          <span className="eyebrow">DATA POSTURE</span>
          <h2>One governed source, clear next actions.</h2>
          <div className="posture-list">
            <span><KeyRound size={16} /> {overview.access_assignments} access assignments</span>
            <span><UserRound size={16} /> {overview.identities} identities in scope</span>
            <span><Clock3 size={16} /> {overview.mode.freshness}</span>
          </div>
          <div className="trust-note"><Check size={15} /> Evidence-backed, synthetic, illustrative</div>
        </div>
      </section>
      {selected && <ProposalDrawer item={selected} onClose={() => { setSelected(null); load(); }} onDecided={() => undefined} onOpenIdentity={(id) => router.push(`/identity/?id=${id}`)} />}
    </div>
  );
}
