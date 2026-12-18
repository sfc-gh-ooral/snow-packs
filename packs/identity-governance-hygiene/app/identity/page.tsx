'use client';

// Identity 360: one person's access, sign-in methods, and accountable findings. With no ?id it preloads
// the featured identity (the person with the most findings), so nobody has to guess a name.
import { ArrowUpRight, ChevronRight, Fingerprint, KeyRound, Search, Sparkles } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { IdentityAgent } from '@/components/IdentityAgent';
import { ProposalDrawer } from '@/components/ProposalDrawer';
import { ErrorBanner, LoadingState, PageIntro, ProposalRow, formatDate, initials } from '@/components/ui';
import { data } from '@/lib/client';
import type { IdentityDetail, IdentitySummary, RemediationItem } from '@/lib/types';
import { useMode } from '@/lib/use-mode';

function Chooser({ onOpen }: { onOpen: (id: string) => void }) {
  const [search, setSearch] = useState('');
  const [matches, setMatches] = useState<IdentitySummary[]>([]);
  useEffect(() => { data.identities(search || undefined).then(setMatches).catch(() => setMatches([])); }, [search]);
  const featured = matches[0];
  return (
    <div className="page-enter">
      <PageIntro eyebrow="IDENTITY 360" title="Identity, with context." description="Start with a featured identity, then switch to another person only when you need to."
        action={featured && !search ? <button className="primary-button" onClick={() => onOpen(featured.identity_id)}>Open featured identity <ArrowUpRight size={16} /></button> : undefined} />
      <div className="identity-featured-note"><Fingerprint size={17} /><span><strong>Featured identity</strong><small>Preloaded from the identity with the most accountable hygiene work.</small></span></div>
      <label className="identity-search search-field"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Change identity by name or email" aria-label="Change identity" /></label>
      <div className="identity-results">
        {matches.slice(0, 8).map((item) => (
          <button key={item.identity_id} onClick={() => onOpen(item.identity_id)}>
            <span className="mini-avatar large">{initials(item.display_name)}</span>
            <span><strong>{item.display_name}</strong><small>{item.email} · {item.department}</small></span>
            <span className="result-count">{item.finding_count} finding{item.finding_count === 1 ? '' : 's'}</span>
            <ChevronRight size={16} />
          </button>
        ))}
      </div>
    </div>
  );
}

function Identity() {
  const router = useRouter();
  const requested = useSearchParams().get('id');
  const mode = useMode();
  const [identity, setIdentity] = useState<IdentityDetail>();
  const [choosing, setChoosing] = useState(false);
  const [agentOpen, setAgentOpen] = useState(false);
  const [selected, setSelected] = useState<RemediationItem | null>(null);
  const [error, setError] = useState('');

  const load = (id: string | null) => {
    setError('');
    const target = id ? Promise.resolve(id) : data.identities().then((rows) => rows[0].identity_id);
    target.then((value) => data.identity(value)).then(setIdentity).catch((e: Error) => setError(e.message));
  };
  useEffect(() => { setIdentity(undefined); setChoosing(false); load(requested); }, [requested]);

  const open = (id: string) => { setChoosing(false); router.push(`/identity/?id=${id}`); };
  if (choosing) return <Chooser onOpen={open} />;
  if (error && !identity) return <ErrorBanner message={error} />;
  if (!identity) return <LoadingState />;

  return (
    <div className="page-enter">
      <div className="identity-action-row">
        <button className="back-link" onClick={() => setChoosing(true)}><ChevronRight size={15} className="rotate-left" /> Change identity</button>
        <button className="secondary-button" onClick={() => setAgentOpen(true)}><Sparkles size={16} /> Ask about this identity</button>
      </div>
      <PageIntro eyebrow="IDENTITY 360" title={identity.display_name} description={`${identity.title} · ${identity.department} · ${identity.email}`} action={<span className={`lifecycle-chip ${identity.lifecycle_state.toLowerCase()}`}>{identity.lifecycle_state}</span>} />
      <section className="identity-grid">
        <div className="identity-hero">
          <div className="identity-avatar">{initials(identity.display_name)}</div>
          <div><span className="eyebrow">ACCOUNTABILITY</span><h2>{identity.manager_name}</h2><p>Manager and accountable owner context</p></div>
          <div className="identity-stat"><strong>{identity.finding_count}</strong><span>open findings</span></div>
        </div>
        <div className="identity-section">
          <div className="section-heading"><div><span className="eyebrow">ACCESS INVENTORY</span><h2>Assignments in scope</h2></div></div>
          <div className="access-list">
            {identity.access.map((item) => (
              <div className="access-item" key={item.assignment_id}>
                <div><strong>{item.entitlement_name}</strong><small>{item.application_name} · {item.source.toLowerCase()} assignment · {item.risk_level.toLowerCase()} business risk</small></div>
                <span className={`risk-chip ${item.risk_level.toLowerCase()}`}>{item.risk_level}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="identity-section">
          <div className="section-heading"><div><span className="eyebrow">AUTHENTICATION</span><h2>Methods and assurance</h2></div></div>
          <div className="auth-list">
            {identity.authentication_methods.map((method) => (
              <div className="auth-item" key={`${method.method}-${method.enrolled_on}`}>
                <div className={`auth-icon ${method.phishing_resistant ? 'secure' : 'weak'}`}>{method.phishing_resistant ? <Fingerprint size={17} /> : <KeyRound size={17} />}</div>
                <div><strong>{method.method}</strong><small>Last used {formatDate(method.last_used_on)}</small></div>
                <span className={method.phishing_resistant ? 'assurance good' : 'assurance warn'}>{method.phishing_resistant ? 'Resistant' : 'Review'}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="section-block identity-findings">
        <div className="section-heading"><div><span className="eyebrow">ACCOUNTABLE WORK</span><h2>Findings attached to this identity</h2></div></div>
        {identity.findings.length ? identity.findings.map((item) => <ProposalRow key={item.proposal_id} item={item} onClick={() => setSelected(item)} />) : <div className="empty-state compact">No open findings for this identity.</div>}
      </section>
      {selected && <ProposalDrawer item={selected} onClose={() => { setSelected(null); load(identity.identity_id); }} onDecided={() => undefined} onOpenIdentity={open} />}
      <IdentityAgent identity={identity} mode={mode?.mode ?? 'sample'} open={agentOpen} onClose={() => setAgentOpen(false)} />
    </div>
  );
}

export default function IdentityPage() {
  return <Suspense fallback={<LoadingState />}><Identity /></Suspense>;
}
