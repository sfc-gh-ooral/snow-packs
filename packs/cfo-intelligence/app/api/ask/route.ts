import { ask } from '@/lib/live-data';
import { isPersona } from '@/lib/types';
import { bad, live } from '../_shared';
export async function POST(req: Request) {
  const { question, persona } = await req.json().catch(() => ({}));
  if (typeof question !== 'string' || !question.trim() || question.length > 1000) return bad('A question is required');
  if (!isPersona(persona)) return bad('Unknown persona');
  return live(() => ask(persona, question.trim()));
}
