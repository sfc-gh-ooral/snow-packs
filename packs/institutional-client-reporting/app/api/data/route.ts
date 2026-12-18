import { NextResponse } from 'next/server';
import { isClientId, type IcrData } from '@/lib/icr-data';
import { mockData } from '@/lib/mock-data';
import { isSnowflakeConfigured } from '@/lib/snowflake';

// One entry point for every screen. Uses Snowflake when .env.local is configured and the user
// hasn't switched to Sample mode (x-icr-mode: sample); otherwise the bundled synthetic data.
// Live failures are returned as errors, never silently replaced with sample data.
const OPS = new Set<keyof IcrData>(['firm', 'client', 'letter', 'draftLetter', 'approveLetter', 'delivery', 'ask']);
const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

function validate(op: string, args: unknown[]): string | null {
  if (op !== 'firm' && !isClientId(args[0])) return 'Unknown client';
  if (op === 'approveLetter' && !/^L-C0[1-6]-[A-Z0-9]{4,12}$/.test(String(args[1]))) return 'Unknown draft';
  if (op === 'ask' && (typeof args[1] !== 'string' || !args[1].trim() || args[1].length > 400)) return 'Question must be 1 to 400 characters';
  return null;
}

export async function POST(request: Request) {
  const { op, args } = await request.json();
  if (!OPS.has(op) || !Array.isArray(args)) return bad('Unknown operation');
  const err = validate(op, args);
  if (err) return bad(err);
  const wantSample = request.headers.get('x-icr-mode') === 'sample';
  const impl: IcrData = isSnowflakeConfigured() && !wantSample ? (await import('@/lib/live-data')).liveData : mockData;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await (impl[op as keyof IcrData] as (...a: any[]) => Promise<unknown>)(...args);
    return NextResponse.json(result ?? { notFound: true });
  } catch (error) {
    console.error(`${op} failed:`, error);
    return NextResponse.json({ error: String(error instanceof Error ? error.message : error) }, { status: 502 });
  }
}
