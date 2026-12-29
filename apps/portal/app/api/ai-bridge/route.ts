import { NextRequest, NextResponse } from 'next/server';
import { answerJob, helperAllowed, takeJob } from '../../../lib/aiBridge';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Used only by scripts/ai-helper.mjs, which proves itself with its own key instead of a portal sign-in.
const no = () => NextResponse.json({ error: 'Not found' }, { status: 404 });

export async function GET(request: NextRequest) {
  if (!helperAllowed(request.headers.get('authorization'))) return no();
  return NextResponse.json({ job: await takeJob(20_000, request.signal) }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: NextRequest) {
  if (!helperAllowed(request.headers.get('authorization'))) return no();
  const body = await request.json().catch(() => null);
  const status = Number(body?.status);
  if (typeof body?.id !== 'string' || typeof body?.answer !== 'string' || body.answer.length > 1_000_000 || !Number.isInteger(status) || status < 200 || status > 599) return no();
  return NextResponse.json({ ok: answerJob(body.id, status, body.answer) });
}
