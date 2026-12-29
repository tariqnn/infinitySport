import { NextRequest, NextResponse } from 'next/server';
import { useVoice } from '../../../../../lib/aiBridge';
import { warmUp } from '../../../../../lib/assistant';
import { PORTAL_SESSION_COOKIE, readPortalSession } from '../../../../../lib/authSession';
import { hasSameRequestOrigin } from '../../../../../lib/requestOrigin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_SOUND = 3 * 1024 * 1024;
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Called when someone opens the assistant, so the first answer comes sooner. */
export async function GET(request: NextRequest) {
  if (!(await readPortalSession(request.cookies.get(PORTAL_SESSION_COOKIE)?.value))) return fail('Please sign in again.', 401);
  void warmUp(request.nextUrl.searchParams.get('language') === 'ar', request.nextUrl.searchParams.get('spoken') === '1');
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}

/** A recording in, its words out. Or a sentence in, its sound out. Nothing is stored. */
export async function POST(request: NextRequest) {
  if (!(await readPortalSession(request.cookies.get(PORTAL_SESSION_COOKIE)?.value))) return fail('Please sign in again.', 401);
  if (!hasSameRequestOrigin(request)) return fail('Request rejected.', 403);
  try {
    if ((request.headers.get('content-type') ?? '').startsWith('audio/')) {
      if (Number(request.headers.get('content-length')) > MAX_SOUND) return fail('That was too long.', 413);
      const sound = Buffer.from(await request.arrayBuffer());
      if (!sound.length || sound.length > MAX_SOUND) return fail('That was too long.', 413);
      const heard = await useVoice({ kind: 'listen', audio: sound.toString('base64'), language: request.nextUrl.searchParams.get('language') === 'ar' ? 'ar' : 'en' });
      return NextResponse.json({ text: String(heard.text ?? '').slice(0, 1500), language: heard.language === 'ar' ? 'ar' : 'en' }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const input = await request.json().catch(() => null);
    const text = typeof input?.text === 'string' ? input.text.trim() : '';
    if (!text || text.length > 400) return fail('Nothing to say.', 400);
    const said = await useVoice({ kind: 'speak', text, language: input.language === 'ar' ? 'ar' : 'en' });
    if (typeof said.audio !== 'string') return fail('The voice is offline.', 503);
    return new NextResponse(new Uint8Array(Buffer.from(said.audio, 'base64')), { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' } });
  } catch {
    return fail('The voice is offline.', 503);
  }
}
