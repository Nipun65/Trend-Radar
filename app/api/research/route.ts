import { NextResponse } from 'next/server';
import { research } from '@/lib/research';
import { limited, missingKeys } from '@/lib/guard';

export const maxDuration = 300;
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const topic = typeof body?.topic === 'string' ? body.topic.trim() : '';
  if (!topic || topic.length > 80) return fail('Enter a topic of up to 80 characters.', 400);
  const missing = missingKeys();
  if (missing.length) return fail(`Add ${missing.join(' and ')} to .env.local, then restart.`, 500);
  if (limited(req, 'research', 20)) return fail('Limit of 20 searches an hour reached.', 429);
  try { return NextResponse.json(await research(topic)); }
  catch (e) { return fail((e as Error).message, 502); }
}
