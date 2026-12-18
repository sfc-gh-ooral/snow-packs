import { commentary } from '@/lib/live-data';
import { isPeriod, isPersona } from '@/lib/types';
import { bad, live } from '../_shared';
export async function POST(req: Request) {
  const { period, persona } = await req.json().catch(() => ({}));
  if (!isPeriod(period) || !isPersona(persona)) return bad('A period and persona are required');
  return live(() => commentary(persona, period));
}
