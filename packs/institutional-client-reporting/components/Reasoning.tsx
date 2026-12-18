'use client';

// Staged progress for AI and agent calls. The steps mirror what the live path does. Steps advance
// on a timer; the last one holds until the real (or sample) answer arrives.
import { Check, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SAMPLE_DELAY_MS } from '@/lib/sample-timing';

export type ReasoningKind = 'ask' | 'draft' | 'delivery';

const STEPS: Record<ReasoningKind, (client: string) => string[]> = {
  ask: (c) => [
    `Connecting as ICR_CLIENT_${c} (secondary roles off)`,
    'Planning with the CLIENT_AGENT Cortex Agent',
    'Generating SQL with Cortex Analyst over CLIENT_REPORTING_SV',
    'Running it on the CLIENT views; the row access policy keeps only this client',
  ],
  draft: (c) => [
    `Reading ${c}'s numbers from the CLIENT views as ICR_CLIENT_${c}`,
    'Adding limit checks and fee checks from REPORTING',
    'Drafting the letter with AI_COMPLETE from the fact pack',
    'Checking every figure against the fact pack; saving to OPS.LETTER_DRAFTS',
  ],
  delivery: (c) => [
    `Reading SHOW GRANTS TO SHARE ICR_${c}_SHARE`,
    'Counting rows in each shared view as ICR_FIRM_ROLE',
    `Counting again as ICR_CLIENT_${c} (the share's grants only)`,
  ],
};

export function Reasoning({ kind, client }: { kind: ReasoningKind; client: string }) {
  const steps = STEPS[kind](client);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const id = window.setInterval(() => { setElapsed(Date.now() - t0); }, 120);
    return () => { window.clearInterval(id); };
  }, []);
  const per = SAMPLE_DELAY_MS[kind] / steps.length;
  const step = Math.min(steps.length - 1, Math.floor(elapsed / per));
  return (
    <div className="reasoning fade-up" role="status" aria-live="polite">
      <div className="flex items-center justify-between gap-3 mb-2">
        <span className="text-xs font-semibold" style={{ color: 'var(--oxblood)' }}>Working</span>
        <span className="text-[11px] muted tabular">{(elapsed / 1000).toFixed(1)}s</span>
      </div>
      <ol className="space-y-1.5">
        {steps.map((s, i) => {
          const state = i < step ? 'done' : i === step ? 'active' : 'todo';
          return (
            <li key={s} className={`reasoning-step ${state} flex items-center gap-2 text-xs`}>
              {state === 'done' ? <Check className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--teal)' }} aria-hidden />
                : state === 'active' ? <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" style={{ color: 'var(--oxblood)' }} aria-hidden />
                : <span className="w-3.5 h-3.5 shrink-0 rounded-full border" style={{ borderColor: 'var(--border)' }} aria-hidden />}
              <span style={{ overflowWrap: 'anywhere' }}>{s}</span>
            </li>
          );
        })}
      </ol>
      <div className="reasoning-bar mt-3" aria-hidden><span style={{ width: `${Math.min(96, (elapsed / SAMPLE_DELAY_MS[kind]) * 100)}%` }} /></div>
    </div>
  );
}
