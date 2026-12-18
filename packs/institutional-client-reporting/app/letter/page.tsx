'use client';

// Quarterly letter: AI_COMPLETE drafts it from this client's own numbers (the fact pack), every
// figure is checked against that pack, and a reviewer approves it, which moves the report stage.
import { CheckCircle2, FileSignature, RefreshCw, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { data } from '@/lib/client';
import type { Firm, Letter } from '@/lib/icr-data';
import { checkFigures } from '@/lib/letter';
import { clientName } from '@/lib/clients';
import { useClient } from '@/components/ClientContext';
import { Reasoning } from '@/components/Reasoning';
import { useAsync } from '@/components/useAsync';
import { ErrorBox, PageHeader, Section, Skeleton, SourceTag } from '@/components/ui';

const STAGES = ['Draft', 'In review', 'Approved', 'Delivered'];

export default function LetterPage() {
  const { client } = useClient();
  const [tick, setTick] = useState(0);
  const firm = useAsync(() => data.firm(), [tick]);
  const saved = useAsync(() => data.letter(client), [client]);
  const [letter, setLetter] = useState<Letter | null>(null);
  const [busy, setBusy] = useState<'draft' | 'approve' | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setLetter(saved.data ?? null); setErr(null); }, [saved.data, client]);

  const draft = async () => {
    setBusy('draft'); setErr(null);
    try { setLetter(await data.draftLetter(client)); } catch (e) { setErr(String((e as Error).message)); } finally { setBusy(null); }
  };
  const approve = async () => {
    if (!letter) return;
    setBusy('approve'); setErr(null);
    try { setLetter(await data.approveLetter(client, letter.draftId)); setTick((t) => t + 1); } catch (e) { setErr(String((e as Error).message)); } finally { setBusy(null); }
  };
  const report = firm.data?.reports.find((r) => r.clientId === client);
  const checks = letter ? checkFigures(letter.text, letter.facts) : [];
  const bad = checks.filter((c) => !c.ok).length;

  return (
    <>
      <PageHeader eyebrow={`${clientName(client)} · Q3 2026`} title="Quarterly letter"
        sub="Drafted by AI from this client's own numbers only, checked figure by figure against that fact pack, then reviewed and approved before delivery."
        powered={['Cortex AI_COMPLETE', 'Row Access Policy (fact pack read as the client role)', 'OPS.LETTER_DRAFTS audit']}>
        {letter && <SourceTag p={letter.provenance} ai />}
      </PageHeader>
      {firm.error ? <ErrorBox error={firm.error} /> : !firm.data || saved.loading ? <Skeleton h={340} /> : (
        <div className="grid gap-5">
          {report && <Stages firm={firm.data} stage={report.stage} days={report.daysInStage} sla={report.slaDays} waiting={report.waitingOn} />}
          <div className="grid xl:grid-cols-[1.5fr_1fr] gap-5 items-start">
            <Section title={letter ? `Draft ${letter.draftId}` : 'No draft yet'} right={letter && (
              <span className={`pill ${letter.status === 'Approved' ? 'pill-teal' : 'pill-brass'}`}>{letter.status === 'Approved' ? `Approved ${letter.approvedAt}` : 'Draft · awaiting review'}</span>
            )}>
              {busy === 'draft' ? <Reasoning kind="draft" client={client} /> : letter ? (
                <>
                  <div className="text-xs muted mb-3 flex flex-wrap gap-x-4 gap-y-1"><span>Model {letter.model}</span><span>Created {letter.createdAt}</span>
                    {letter.provenance?.source === 'sample' && <span>Sample AI response, recorded from a live run</span>}</div>
                  <article className="letter rounded p-5 sm:p-7" style={{ background: 'var(--surface-2)', borderTop: '3px solid var(--oxblood)' }}>{letter.text}</article>
                </>
              ) : (
                <div className="text-sm text-2 py-6 text-center">
                  <FileSignature className="w-8 h-8 mx-auto mb-2" style={{ color: 'var(--oxblood)' }} aria-hidden />
                  Draft this client&apos;s Q3 letter. It uses only the figures in the fact pack, and every figure is checked before you approve.
                </div>
              )}
              {err && <div className="mt-3"><ErrorBox error={err} /></div>}
              <div className="flex flex-wrap gap-2 mt-4">
                <button className="btn btn-primary" onClick={draft} disabled={!!busy || letter?.status === 'Approved'}>
                  <RefreshCw className={`w-4 h-4 ${busy === 'draft' ? 'animate-spin' : ''}`} aria-hidden />{letter ? 'Redraft' : 'Draft with AI_COMPLETE'}</button>
                {letter && letter.status === 'Draft' && (
                  <button className="btn" onClick={approve} disabled={!!busy || bad > 0} title={bad ? 'Resolve unmatched figures first' : 'Approve and move the report to Approved'}>
                    <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--teal)' }} aria-hidden />{busy === 'approve' ? 'Approving…' : 'Approve letter'}</button>
                )}
                {letter && letter.status === 'Draft' && bad > 0 && <span className="text-xs self-center" style={{ color: 'var(--danger)' }}>Resolve unmatched figures before approving.</span>}
              </div>
            </Section>
            <div className="grid gap-5">
              {letter && (
                <Section title="Figure check" right={<span className={`pill ${bad ? 'pill-danger' : 'pill-teal'}`}>{checks.length - bad} of {checks.length} match</span>}>
                  <p className="text-xs muted mb-2">Every percentage, dollar amount and percentage-point figure in the draft, looked up in the fact pack.</p>
                  <ul className="flex flex-wrap gap-1.5">{checks.map((c) => (
                    <li key={c.figure} className={`pill ${c.ok ? 'pill-line' : 'pill-danger'}`}>{c.ok ? <CheckCircle2 className="w-3 h-3" style={{ color: 'var(--teal)' }} aria-hidden /> : <XCircle className="w-3 h-3" aria-hidden />}{c.figure}</li>
                  ))}</ul>
                </Section>
              )}
              <Section title="Fact pack" right={<span className="text-xs muted">{letter ? `${letter.facts.length} facts` : 'built when drafting'}</span>}>
                {letter ? (
                  <dl className="grid gap-2 text-[13px]">{letter.facts.map((f) => (
                    <div key={f.label} className="grid gap-0.5"><dt className="muted text-xs">{f.label}</dt><dd className="font-medium" style={{ overflowWrap: 'anywhere' }}>{f.value}</dd></div>
                  ))}</dl>
                ) : <p className="text-sm text-2">Returns, attribution and holdings read as <code>ICR_CLIENT_{client}</code>, plus the firm&apos;s guideline and fee checks for its mandates.</p>}
              </Section>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Stages({ firm, stage, days, sla, waiting }: { firm: Firm; stage: string; days: number; sla: number; waiting: string | null }) {
  const idx = STAGES.indexOf(stage);
  const late = idx < 2 && days > sla;
  return (
    <div className="card fade-up p-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <ol className="flex flex-wrap items-center gap-2" aria-label="Report stage">
          {STAGES.map((s, i) => (
            <li key={s} className="flex items-center gap-2 text-sm" aria-current={i === idx ? 'step' : undefined}>
              <span className="stage-dot" style={{ background: i < idx ? 'var(--teal)' : i === idx ? (late ? 'var(--danger)' : 'var(--oxblood)') : 'var(--border)' }} />
              <span className={i === idx ? 'font-semibold' : 'text-2'}>{s}</span>
              {i < STAGES.length - 1 && <span className="muted" aria-hidden>→</span>}
            </li>
          ))}
        </ol>
        <span className="text-sm text-2">{days === 0 ? 'Entered today' : days === 1 ? '1 day in stage' : `${days} days in stage`} · SLA {sla} days{waiting ? ` · waiting on ${waiting.toLowerCase()}` : ''}</span>
        {late && <span className="pill pill-danger">Past SLA</span>}
        <span className="text-xs muted ml-auto">OPS.REPORT_STATUS · as of {firm.asOf}</span>
      </div>
    </div>
  );
}
