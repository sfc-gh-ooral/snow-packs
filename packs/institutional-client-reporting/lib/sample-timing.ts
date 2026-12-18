// Sample-mode response time per AI surface, in ms, close to the live latencies measured on the
// example account (see README); jitter keeps it from feeling canned.
export const SAMPLE_DELAY_MS = { ask: 7000, draft: 7500, approve: 1200, delivery: 2200 } as const;
export const jitter = (ms: number) => ms + Math.round((Math.random() - 0.5) * 1400);
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
