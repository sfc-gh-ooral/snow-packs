'use client';

import { CheckCircle2, Download, NotebookPen, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Reasoning } from '@/components/Reasoning';
import { useFinance } from '@/components/Shell';
import { Badge, Card, ErrorBox, PageHead } from '@/components/ui';
import { draftCommentary } from '@/lib/client';
import { type Commentary, period } from '@/lib/types';

export default function CommentaryPage() {
  const { period: p, persona } = useFinance();
  const [busy, setBusy] = useState(false);
  const [c, setC] = useState<Commentary>();
  const [text, setText] = useState('');
  const [err, setErr] = useState<string>();
  const stale = c && (c.period !== p || c.persona !== persona);
  const draft = async () => {
    setBusy(true); setErr(undefined); setC(undefined);
    try { const r = await draftCommentary(persona, p); setC(r); setText(r.draft); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  const exportMd = () => {
    const blob = new Blob([`# Variance commentary: ${period(c!.period).label}\n\n${text}\n\n---\nDrafted with ${c!.model}; reviewed and edited before export. Synthetic data.\n`], { type: 'text/markdown' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `variance-commentary-${c!.period.toLowerCase()}.md`; a.click();
    URL.revokeObjectURL(a.href);
  };
  const failed = c?.check.filter((x) => !x.ok) ?? [];

  return (
    <>
      <PageHead title="Variance commentary" lede={`Draft the ${period(p).label} narrative from the variance table, edit it, then export. Every dollar figure is checked against the fact pack.`}
        right={<button className="btn btn-primary" onClick={draft} disabled={busy}><NotebookPen className="w-4 h-4" aria-hidden />{busy ? 'Drafting…' : c ? 'Redraft' : 'Draft commentary'}</button>} />
      {busy && <Reasoning kind="commentary" />}
      {err && <ErrorBox error={err} />}
      {!c && !busy && !err && (
        <div className="card p-6 text-sm text-2">
          <p className="mb-2">The draft is written by <strong>AI_COMPLETE</strong> from a fact pack built in SQL: the period’s P&L lines, the largest favorable and unfavorable lines by cost center, the NII rate/volume split, FX translation effects and any unreconciled intercompany billing.</p>
          <p>It sees only what your role sees: switch “Viewing as” to the UK controller and the draft covers Marrowind Bank UK plc alone.</p>
        </div>
      )}
      {c && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <Card eyebrow={`${period(c.period).label} · AI draft, review before use`} title="Draft"
            right={<div className="flex flex-wrap gap-2 items-center">
              {c.source === 'sample' ? <Badge kind="sample">Sample AI response</Badge> : <Badge kind="fav">{c.model} · {(c.latencyMs / 1000).toFixed(1)}s</Badge>}
              <button className="btn" onClick={exportMd}><Download className="w-4 h-4" aria-hidden />Export .md</button></div>}>
            {stale && <p className="text-xs unfav mb-2">The period or role changed since this draft. Redraft to match.</p>}
            <label className="sr-only" htmlFor="draft">Commentary draft (editable)</label>
            <textarea id="draft" className="memo w-full rounded-lg p-3" rows={22} value={text} onChange={(e) => setText(e.target.value)}
              style={{ background: 'var(--sheet-2)', border: '1px solid var(--rule)', resize: 'vertical' }} />
            <p className="text-xs text-3 mt-1">Edits stay in this browser tab. Export downloads the edited text as Markdown.</p>
          </Card>
          <div className="space-y-5 min-w-0">
            <Card eyebrow="Figure check" title={failed.length ? `${failed.length} figure${failed.length > 1 ? 's' : ''} not in the fact pack` : `All ${c.check.length} dollar figures match the fact pack`}>
              <ul className="space-y-1 text-sm">
                {c.check.map((x) => <li key={x.figure} className="flex items-center gap-2">{x.ok ? <CheckCircle2 className="w-4 h-4 fav" aria-hidden /> : <XCircle className="w-4 h-4 unfav" aria-hidden />}<span className="num">{x.figure}</span>{!x.ok && <span className="text-xs unfav">not in the facts</span>}</li>)}
              </ul>
              <p className="text-xs text-3 mt-2">The check runs in code on the original draft: each $ figure must appear verbatim in the fact pack. It does not judge wording.</p>
            </Card>
            <Card eyebrow="Fact pack" title={`${c.facts.length} facts sent to the model`}>
              <ul className="space-y-2 text-xs text-2">{c.facts.map((f) => <li key={f.key} style={{ overflowWrap: 'anywhere' }}>{f.text}</li>)}</ul>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
