// Browser-side access to IcrData. The hosted /try/ build has no server, so it calls the sample
// implementation directly; otherwise every call goes to /api/data, which picks sample or live.
import type { IcrData } from './icr-data';
import { HOSTED_EXAMPLE } from './hosted';
import { mockData } from './mock-data';
import { preferSample } from './mode';

type Op = keyof IcrData;

async function call<T>(op: Op, args: unknown[]): Promise<T> {
  const res = await fetch('/api/data', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(preferSample() ? { 'x-icr-mode': 'sample' } : {}) }, body: JSON.stringify({ op, args }) });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
  return (json && json.notFound ? null : json) as T;
}

const remote = new Proxy({} as IcrData, {
  get: (_t, op: Op) => (...args: unknown[]) => call(op, args),
});

export const data: IcrData = HOSTED_EXAMPLE ? mockData : remote;
