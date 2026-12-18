import { runForecast } from '@/lib/live-data';
import { isPersona } from '@/lib/types';
import { bad, live } from '../_shared';
export async function POST(req: Request) {
  const { persona } = await req.json().catch(() => ({}));
  if (!isPersona(persona)) return bad('Unknown persona');
  return live(() => runForecast(persona));
}
