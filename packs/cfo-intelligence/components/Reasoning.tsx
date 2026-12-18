'use client';

// Staged progress for AI and Snowpark calls. The steps mirror what the live path actually does. Steps
// advance on a timer; the last one holds until the real (or sample) answer arrives.
import { Check, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SAMPLE_DELAY_MS } from '@/lib/sample-timing';

export type ReasoningKind = keyof typeof SAMPLE_DELAY_MS;

const STEPS: Record<ReasoningKind, string[]> = {
  commentary: [
    'Applying the entity row access policy for this role',
    'Reading variances from the BVA and CONSOLIDATED Dynamic Tables',
    'Building the fact pack: top variances, rate/volume, FX, intercompany',
    'Drafting the narrative with AI_COMPLETE',
    'Checking every dollar figure against the fact pack',
  ],
  ask: [
    'Sending the question to the Cortex Agent',
    'Planning with the FINANCE_SV semantic view',
    'Generating SQL with Cortex Analyst; row access policy applied',
    'Writing the answer from the query results',
  ],
  forecast: [
    'Calling the RUN_DRIVER_FORECAST Snowpark procedure',
    'Projecting balances and rates from the last three closed months',
    'Writing November and December lines to FORECAST_DRIVER',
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
        <span className="eyebrow">Working</span>
        <span className="text-[11px] text-3 num">{(elapsed / 1000).toFixed(1)}s</span>
      </div>
      <ol className="space-y-1.5">
        {steps.map((s, i) => {
          const state = i < step ? 'done' : i === step ? 'active' : 'todo';
          return (
            <li key={s} className={`reasoning-step ${state} flex items-center gap-2 text-xs`}>
              {state === 'done' ? <Check className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--fav)' }} aria-hidden />
                : state === 'active' ? <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" aria-hidden />
                : <span className="w-3.5 h-3.5 shrink-0 rounded-full border" style={{ borderColor: 'var(--rule)' }} aria-hidden />}
              <span>{s}</span>
            </li>
          );
        })}
      </ol>
      <div className="reasoning-bar mt-3" aria-hidden><span style={{ width: `${Math.min(96, (elapsed / SAMPLE_DELAY_MS[kind]) * 100)}%` }} /></div>
    </div>
  );
}
