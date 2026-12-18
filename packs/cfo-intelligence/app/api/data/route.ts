import { consolidated, entityDetail, outlook, variance } from '@/lib/live-data';
import { isPeriod, isPersona } from '@/lib/types';
import { bad, ENTITY_ID, live } from '../_shared';

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const op = q.get('op'), p = q.get('period') ?? 'Q3-2026', who = q.get('persona') ?? 'cfo', entity = q.get('entity') ?? '';
  if (!isPersona(who)) return bad('Unknown persona');
  if (op === 'outlook') return live(() => outlook(who));
  if (!isPeriod(p)) return bad('Unknown period');
  if (op === 'consolidated') return live(() => consolidated(who, p));
  if (op === 'variance') return live(() => variance(who, p));
  if (op === 'entity') return ENTITY_ID.test(entity) ? live(() => entityDetail(who, p, entity)) : bad('Unknown entity');
  return bad('Unknown op');
}
