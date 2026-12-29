import { NextRequest, NextResponse } from 'next/server';
import { AiOffline } from '../../../../lib/aiBridge';
import { runAssistant } from '../../../../lib/assistant';
import { PORTAL_SESSION_COOKIE, readPortalSession } from '../../../../lib/authSession';
import { hasSameRequestOrigin } from '../../../../lib/requestOrigin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const busy = new Set<string>();

/** Answers as lines of JSON: what it is doing, then the answer. The blank lines keep the connection open. */
export async function POST(request: NextRequest) {
  const session = await readPortalSession(request.cookies.get(PORTAL_SESSION_COOKIE)?.value);
  if (!session) return fail('Please sign in again.', 401);
  if (!hasSameRequestOrigin(request)) return fail('Request rejected.', 403);
  const input = await request.json().catch(() => null);
  const turns: any[] = Array.isArray(input?.messages) ? input.messages : [];
  const valid = turns.length > 0 && turns.length <= 40 && turns.every((turn) => (turn?.role === 'user' || turn?.role === 'assistant') && typeof turn.content === 'string' && turn.content.trim() && turn.content.length <= 4000);
  if (!valid || turns.at(-1).role !== 'user' || turns.at(-1).content.length > 1500) return fail('Write a shorter question.', 400);
  if (busy.has(session.email)) return fail('The assistant is still answering your last question.', 429);
  busy.add(session.email);
  const history = turns.slice(-10).map((turn) => ({ role: turn.role, content: turn.content.trim().slice(0, 4000) }));
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (value: string) => { try { controller.enqueue(encoder.encode(`${value}\n`)); } catch { /* the person closed the page */ } };
      const beat = setInterval(() => send(''), 5_000);
      try {
        send(JSON.stringify({ type: 'start' }));
        const reply = await runAssistant(request, history, input?.language === 'ar' ? 'ar' : 'en', (doing) => send(JSON.stringify({ type: 'doing', doing })), input?.spoken === true);
        send(JSON.stringify({ type: 'answer', ...reply }));
      } catch (error) {
        if (!(error instanceof AiOffline)) console.error('[assistant] failed', error);
        else console.warn('[assistant] offline:', error.message);
        send(JSON.stringify({ type: 'offline' }));
      } finally {
        clearInterval(beat); busy.delete(session.email);
        try { controller.close(); } catch { /* already closed */ }
      }
    },
  });
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' } });
}
