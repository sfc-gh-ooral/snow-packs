'use client';

// Staged progress for AI and agent calls. The steps mirror what the live path does. Steps advance
// on a timer; the last one holds until the real (or sample) answer arrives.
import { Check, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SAMPLE_DELAY_MS } from '@/lib/sample-timing';

export type ReasoningKind = 'ask' | 'draft' | 'preview';

const STEPS: Record<ReasoningKind, (tier: string) => string[]> = {
  ask: (t) => [
    `Switching to the ${t} preview role (holds the ${t.toUpperCase()}_TIER database role)`,
    'Planning with the PRODUCT_AGENT Cortex Agent',
    'Generating SQL with Cortex Analyst over ISSUER_INTELLIGENCE_SV',
    'Running it on the secure views; masking policies apply',
  ],
  draft: (t) => [
    `Reading the ${t} tier's tables and column descriptions`,
    'Drafting listing copy with AI_COMPLETE (structured output)',
    'Saving the draft to OPS.LISTING_DRAFTS',
  ],
  preview: () => [
    'Querying the secure view as DPP_BASIC_CONSUMER',
    'Querying as DPP_STANDARD_CONSUMER',
    'Querying as DPP_PREMIUM_CONSUMER',
  ],
};

export function Reasoning({ kind, tier = 'Premium' }: { kind: ReasoningKind; tier?: string }) {
  const steps = STEPS[kind](tier);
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
        <span className="text-xs font-semibold" style={{ color: 'var(--jade)' }}>Working</span>
        <span className="text-xs muted tabular">{(elapsed / 1000).toFixed(1)}s</span>
      </div>
      <ol className="space-y-1.5">
        {steps.map((s, i) => {
          const state = i < step ? 'done' : i === step ? 'active' : 'todo';
          return (
            <li key={s} className={`reasoning-step ${state} flex items-center gap-2 text-xs`}>
              {state === 'done' ? <Check className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--jade)' }} aria-hidden />
                : state === 'active' ? <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" style={{ color: 'var(--jade)' }} aria-hidden />
                : <span className="w-3.5 h-3.5 shrink-0 rounded-full border" style={{ borderColor: 'var(--border)' }} aria-hidden />}
              <span>{s}</span>
            </li>
          );
        })}
      </ol>
      <div className="reasoning-bar mt-3" aria-hidden><span style={{ width: `${Math.min(96, (elapsed / SAMPLE_DELAY_MS[kind]) * 100)}%` }} /></div>
    </div>
  );
}
