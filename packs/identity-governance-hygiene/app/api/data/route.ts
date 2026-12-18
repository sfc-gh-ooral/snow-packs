import { NextResponse } from 'next/server';
import type { IdentityData } from '@/lib/identity-data';
import { mockData } from '@/lib/mock-data';
import { isSnowflakeConfigured } from '@/lib/snowflake';

// One entry point for every screen. Uses Snowflake when .env.local is configured and the user
// hasn't switched to Sample (x-igh-mode: sample); otherwise the bundled synthetic data.
// Live failures are returned as errors, never silently replaced with sample data.
const OPS = new Set<keyof IdentityData>(['status', 'overview', 'identities', 'identity', 'queue', 'decisions', 'decide', 'ask']);
const DECISIONS = new Set(['ACCEPT', 'EDIT', 'REJECT', 'ESCALATE']);
const ID = /^[A-Z]{2,4}-\d{4}$/;
const USE_CASES = new Set(['OWNERLESS_ACCESS', 'STALE_LEAVER_ACCESS', 'WEAK_AUTHENTICATION', 'EXCESSIVE_ACCESS', 'POOR_DESCRIPTION']);
const text = (value: unknown, max: number) => value === undefined || value === null || (typeof value === 'string' && value.length <= max);

function invalid(op: string, args: unknown[]): string | null {
  if (op === 'identities' && !text(args[0], 80)) return 'Search terms are limited to 80 characters';
  if (op === 'identity' && !(typeof args[0] === 'string' && ID.test(args[0]))) return 'Invalid identity';
  if (op === 'queue' && args[0] != null && !USE_CASES.has(args[0] as string)) return 'Invalid queue';
  if (op === 'ask' && (typeof args[0] !== 'string' || args[0].trim().length < 3 || args[0].length > 500)) return 'Ask a question of up to 500 characters';
  if (op === 'decide') {
    const body = args[0] as Record<string, unknown> | undefined;
    if (!body || typeof body.proposal_id !== 'string' || !ID.test(body.proposal_id) || !DECISIONS.has(body.decision as string)
      || !text(body.final_value, 500) || !text(body.comment, 500) || typeof body.request_id !== 'string' || body.request_id.length < 8 || body.request_id.length > 100
      || body.expected_status !== 'OPEN') return 'Invalid decision';
  }
  return null;
}

export async function POST(request: Request) {
  let body: { op?: unknown; args?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Request body must be JSON' }, { status: 400 }); }
  const { op, args } = body ?? {};
  if (typeof op !== 'string' || !OPS.has(op as keyof IdentityData) || !Array.isArray(args)) return NextResponse.json({ error: 'Unknown operation' }, { status: 400 });
  const problem = invalid(op, args);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const wantSample = request.headers.get('x-igh-mode') === 'sample';
  const impl: IdentityData = isSnowflakeConfigured() && !wantSample ? (await import('@/lib/live-data')).liveData : mockData;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await (impl[op as keyof IdentityData] as (...a: any[]) => Promise<unknown>)(...args);
    return NextResponse.json(result);
  } catch (error) {
    console.error(`${op} failed:`, error instanceof Error ? error.message : error);
    return NextResponse.json({ error: String(error instanceof Error ? error.message : error) }, { status: 502 });
  }
}
