import { NextRequest, NextResponse } from 'next/server';
import { FamilyProblem, answerRenewal, claim, openFamilyPlayer, redeem, reportAbsence } from '../../../lib/familyRequests';
import { getFirebaseAuth } from '../../../lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Used by families in the phone app. Everyone proves who they are with their app sign-in.
const fail = (code: string, status: number) => NextResponse.json({ error: code }, { status });

export async function POST(request: NextRequest) {
  const token = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) return fail('SIGN_IN', 401);
  let uid: string;
  try { uid = (await getFirebaseAuth().verifyIdToken(token)).uid; } catch { return fail('SIGN_IN', 401); }
  const body = await request.json().catch(() => null);
  if (!body || typeof body.playerId !== 'string' || typeof body.action !== 'string') return fail('BAD_REQUEST', 400);
  try {
    const player = await openFamilyPlayer(uid, body.playerId);
    switch (body.action) {
      case 'renew': return NextResponse.json(await answerRenewal(player, body.answer ?? null));
      case 'absence': return NextResponse.json(await reportAbsence(player, body.day ?? null, body.reason));
      case 'redeem': return NextResponse.json(await redeem(player, String(body.itemId ?? ''), String(body.requestId ?? '')));
      case 'claim': return NextResponse.json(await claim(player, String(body.key ?? '')));
      default: return fail('BAD_REQUEST', 400);
    }
  } catch (error) {
    if (error instanceof FamilyProblem) return fail(error.code, error.status);
    console.error('[family] request failed', body.action, error);
    return fail('TRY_AGAIN', 503);
  }
}
