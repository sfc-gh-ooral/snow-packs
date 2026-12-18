import { NextResponse } from 'next/server';
import { CONSUMER_ID, PREVIEW_TABLES, isTier, type DppData } from '@/lib/dpp-data';
import { mockData } from '@/lib/mock-data';
import { isSnowflakeConfigured } from '@/lib/snowflake';

// One entry point for every screen. Uses Snowflake when .env.local is configured and the user
// hasn't switched to Sample mode (x-dpp-mode: sample); otherwise the bundled synthetic data.
// Live failures are returned as errors, never silently replaced with sample data.
const OPS = new Set<keyof DppData>(['catalog', 'maskPreview', 'semanticView', 'listing', 'draftListing', 'ask', 'usage', 'consumer']);
const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

function validate(op: string, args: unknown[]): string | null {
  if (op === 'maskPreview' && !(PREVIEW_TABLES as readonly string[]).includes(String(args[0]))) return 'Unknown table';
  if ((op === 'listing' || op === 'draftListing' || op === 'ask') && !isTier(args[0])) return 'Unknown tier';
  if (op === 'ask' && (typeof args[1] !== 'string' || !args[1].trim() || args[1].length > 400)) return 'Question must be 1 to 400 characters';
  if (op === 'consumer' && !CONSUMER_ID.test(String(args[0]))) return 'Unknown consumer';
  return null;
}

export async function POST(request: Request) {
  const { op, args } = await request.json();
  if (!OPS.has(op) || !Array.isArray(args)) return bad('Unknown operation');
  const err = validate(op, args);
  if (err) return bad(err);

  const wantSample = request.headers.get('x-dpp-mode') === 'sample';
  const impl: DppData = isSnowflakeConfigured() && !wantSample ? (await import('@/lib/live-data')).liveData : mockData;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await (impl[op as keyof DppData] as (...a: any[]) => Promise<unknown>)(...args);
    return NextResponse.json(result ?? { notFound: true });
  } catch (error) {
    console.error(`${op} failed:`, error);
    return NextResponse.json({ error: String(error instanceof Error ? error.message : error) }, { status: 502 });
  }
}
