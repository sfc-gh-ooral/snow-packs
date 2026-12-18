// Sample-mode response times in ms, [min, max] with jitter in between. Live warehouse queries take well
// under a second; live Identity Agent calls measured 14-31 s on this data, so Sample waits long enough
// for the steps to read like a real call. Jitter changes timing only; answers stay deterministic.
export const SAMPLE_DELAY_MS = { data: [250, 550], ask: [4500, 7500] } as const;
