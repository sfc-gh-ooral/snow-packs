import { NextResponse } from 'next/server';
import { isSnowflakeConfigured } from '@/lib/snowflake';
import { DOC_TYPES, type DealData } from '@/lib/types';

// Live mode only: Sample mode runs in the browser on captured files (lib/mock-data.ts).
// Live failures are returned as errors, never replaced with sample data.
const OPS = new Set<keyof DealData>(['overview', 'deal', 'documents', 'document', 'reextract', 'upload', 'monitor', 'company', 'ask']);
const FILE = /^(QR|TS|MEMO)_[A-Z0-9_-]+\.pdf$/;
const MAX_UPLOAD = 4 * 1024 * 1024;

export async function POST(request: Request) {
  const { op, args } = await request.json();
  if (!OPS.has(op) || !Array.isArray(args)) return NextResponse.json({ error: 'Unknown operation' }, { status: 400 });
  if (op === 'deal' && !/^D-\d{3}$/.test(String(args[0]))) return NextResponse.json({ error: 'Unknown deal' }, { status: 400 });
  if (op === 'company' && !/^PC\d{2}$/.test(String(args[0]))) return NextResponse.json({ error: 'Unknown company' }, { status: 400 });
  if ((op === 'document' || op === 'reextract') && !FILE.test(String(args[0]))) return NextResponse.json({ error: 'Unknown document' }, { status: 400 });
  if (op === 'ask' && (typeof args[0] !== 'string' || args[0].length > 500)) return NextResponse.json({ error: 'Invalid question' }, { status: 400 });
  if (op === 'upload') {
    const [name, b64, type] = args;
    if (typeof name !== 'string' || !/\.pdf$/i.test(name) || typeof b64 !== 'string' || !(DOC_TYPES as readonly string[]).includes(type)) return NextResponse.json({ error: 'Upload a PDF and pick its document type.' }, { status: 400 });
    if (b64.length * 0.75 > MAX_UPLOAD) return NextResponse.json({ error: 'PDFs up to 4 MB.' }, { status: 400 });
    if (!Buffer.from(b64.slice(0, 16), 'base64').toString('latin1').startsWith('%PDF')) return NextResponse.json({ error: 'That file is not a PDF.' }, { status: 400 });
  }
  if (!isSnowflakeConfigured()) return NextResponse.json({ error: 'No Snowflake connection is configured. Switch to Sample mode or set up .env.local.' }, { status: 503 });

  const { liveData } = await import('@/lib/live-data');
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await (liveData[op as keyof DealData] as (...a: any[]) => Promise<unknown>)(...args);
    return NextResponse.json(result ?? { notFound: true });
  } catch (error) {
    console.error(`${op} failed:`, error);
    return NextResponse.json({ error: String(error instanceof Error ? error.message : error) }, { status: 502 });
  }
}

export const maxDuration = 120;
