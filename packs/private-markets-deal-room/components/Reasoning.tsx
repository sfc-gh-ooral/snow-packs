'use client';

// Staged progress for AI calls. The steps mirror what the live path actually does. Steps advance on a
// timer; the last one holds until the real (or sample) answer arrives.
import { Check, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SAMPLE_DELAY_MS } from '@/lib/sample-timing';

export type ReasoningKind = keyof typeof SAMPLE_DELAY_MS;

const STEPS: Record<ReasoningKind, string[]> = {
  extract: [
    'Reading the PDF from the DEAL_DOCS stage with TO_FILE',
    'Loading the field template for this document type',
    'Running AI_EXTRACT with citations (Preview) and AI_PARSE_DOCUMENT on PMDR_WH',
    'Rewriting DOC_TEXT and DOC_CHUNKS for this file',
  ],
  upload: [
    'Uploading the PDF to the APP.UPLOADS stage with PUT',
    'Refreshing the stage directory table',
    'Running AI_EXTRACT with citations and AI_PARSE_DOCUMENT on PMDR_WH',
    'Saving the result to APP.UPLOAD_EXTRACTS',
  ],
  similar: [
    'Reading the memo fields extracted by AI_EXTRACT',
    'Searching every deal memo with Cortex Search (DOC_SEARCH)',
    'Joining matches to deal outcomes',
  ],
  ask: [
    'Planning with the Cortex Agent (DEAL_ROOM_AGENT)',
    'Generating SQL with Cortex Analyst on DEAL_ROOM_SV',
    'Searching deal documents with Cortex Search',
    'Composing the answer with citations',
  ],
};

export function Reasoning({ kind }: { kind: ReasoningKind }) {
  const steps = STEPS[kind];
  const [step, setStep] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const per = SAMPLE_DELAY_MS[kind] / steps.length;
    const t0 = Date.now();
    const id = window.setInterval(() => {
      const ms = Date.now() - t0;
      setElapsed(ms);
      setStep(Math.min(steps.length - 1, Math.floor(ms / per)));
    }, 120);
    return () => { window.clearInterval(id); };
  }, [kind, steps.length]);

  return (
    <div className="reasoning" role="status" aria-live="polite">
      <div className="flex items-center justify-between gap-3 mb-2">
        <span className="smallcaps" style={{ color: 'var(--brass)' }}>Working</span>
        <span className="text-[11px] muted tabular">{(elapsed / 1000).toFixed(1)}s</span>
      </div>
      <ol className="space-y-1.5">
        {steps.map((s, i) => {
          const state = i < step ? 'done' : i === step ? 'active' : 'todo';
          return (
            <li key={s} className={`reasoning-step ${state} flex items-center gap-2 text-xs`}>
              {state === 'done' ? <Check className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--ok)' }} aria-hidden />
                : state === 'active' ? <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" style={{ color: 'var(--brass)' }} aria-hidden />
                : <span className="w-3.5 h-3.5 shrink-0 border" style={{ borderColor: 'var(--rule-2)' }} aria-hidden />}
              <span>{s}</span>
            </li>
          );
        })}
      </ol>
      <div className="reasoning-bar mt-3" aria-hidden><span style={{ width: `${Math.min(96, (elapsed / SAMPLE_DELAY_MS[kind]) * 100)}%` }} /></div>
    </div>
  );
}
