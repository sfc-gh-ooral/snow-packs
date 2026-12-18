// Sample-mode response time per AI surface, in ms. Shorter than the live latencies measured on
// the example account (see README) so the walkthrough stays brisk; jitter keeps it from feeling canned.
export const SAMPLE_DELAY_MS = { ask: 7000, draft: 5500, preview: 1800 } as const;
export const jitter = (ms: number) => ms + Math.round((Math.random() - 0.5) * 1200);
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
