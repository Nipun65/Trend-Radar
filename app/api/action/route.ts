import { NextResponse } from 'next/server';
import { chat } from '@/lib/ai';
import { limited, missingKeys } from '@/lib/guard';

const TASKS: Record<string, string> = {
  script: 'Write a ready-to-record short video script for this idea: hook, scenes with on-screen text and voiceover, and a call to action. Plain text.',
  prd: 'Write a one-page product requirements draft for this pain point: problem, target user, evidence, goals, MVP features, out of scope, success metrics, risks. Label assumptions. Plain text.',
  ask: 'Answer the question using only the research data. Say so if the data does not cover it. Plain text, under 200 words.',
};

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const task = typeof body?.kind === 'string' && Object.hasOwn(TASKS, body.kind) ? TASKS[body.kind] : '';
  if (!task) return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
  if (missingKeys().includes('GEMINI_API_KEY')) return NextResponse.json({ error: 'Add GEMINI_API_KEY to .env.local.' }, { status: 500 });
  if (limited(req, 'action', 30)) return NextResponse.json({ error: 'Hourly AI limit reached.' }, { status: 429 });
  try { return NextResponse.json({ text: await chat(task, JSON.stringify(body.data ?? {}).slice(0, 20000)) }); }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 502 }); }
}
