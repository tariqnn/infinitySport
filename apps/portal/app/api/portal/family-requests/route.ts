import { NextRequest, NextResponse } from 'next/server';
import { PORTAL_SESSION_COOKIE, readPortalSession } from '../../../../lib/authSession';
import { prisma } from '../../../../lib/db';
import { ammanDay, handleRedemption, importOldRedemptions, listRedemptions, renewalDue, type RenewalRow } from '../../../../lib/familyRequests';
import { getFirestore } from '../../../../lib/firebase-admin';
import { buildRegistrationMembershipSummaries, buildMembershipChildKey } from '../../../../lib/registrationMembership';
import { matchRegistrationPlayers } from '../../../../lib/registrationPlayers';
import { hasSameRequestOrigin } from '../../../../lib/requestOrigin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const session = (request: NextRequest) => readPortalSession(request.cookies.get(PORTAL_SESSION_COOKIE)?.value);
const list = (value: unknown) => (Array.isArray(value) ? value.filter(Boolean) : []);

export async function GET(request: NextRequest) {
  if (!(await session(request))) return fail('Please sign in again.', 401);
  try {
    // An old order that cannot be read must not hide the rest of the page.
    await importOldRedemptions().catch((error) => console.error('[family] old orders not checked', error));
    const [rows, players, links, redemptions] = await Promise.all([
      prisma.packageRegistration.findMany({ where: { status: 'ACTIVE', isFrozen: false, cycleStartedAt: { not: null } }, include: { receipts: { where: { status: 'ACTIVE', voidedAt: null } } } }),
      getFirestore().collection('players').get(),
      getFirestore().collection('portalVideoRecipientLinks').get(),
      listRedemptions(),
    ]);
    const summaries = await buildRegistrationMembershipSummaries(prisma, rows);
    const matches = matchRegistrationPlayers(rows.map((row) => row.id), players.docs, links.docs);
    const now = Date.now();
    const running = new Set(summaries.filter((summary) => summary.status === 'ACTIVE' && !renewalDue(summary, now)).map((summary) => `${buildMembershipChildKey(summary.studentName, summary.customerAge)}|${summary.packageName}`));
    const phones = new Map(rows.map((row) => [row.id, row.customerPhone]));
    const renewals: RenewalRow[] = summaries.filter((summary) => renewalDue(summary, now) && !running.has(`${buildMembershipChildKey(summary.studentName, summary.customerAge)}|${summary.packageName}`)).map((summary) => {
      const player = matches.get(summary.id)?.data() as Record<string, any> | undefined;
      const renewal = player?.familyRequests?.renewal;
      const at: Date | undefined = renewal?.at?.toDate?.();
      // An answer belongs to this month only. The next month asks again.
      const fresh = at && now - at.getTime() < 35 * 86_400_000 && (!summary.cycleStartedAt || at.getTime() > Date.parse(summary.cycleStartedAt));
      const ended = summary.periodEndsAt ? Math.floor((now - Date.parse(summary.periodEndsAt)) / 86_400_000) : -1;
      const bySessions = summary.trackingType === 'SESSIONS' || (summary.trackingType === 'BOTH' && summary.daysLeft > 5);
      return {
        id: summary.id, name: summary.studentName, phone: phones.get(summary.id) ?? '', packageName: summary.packageName,
        left: bySessions ? summary.sessionsRemaining ?? 0 : summary.daysLeft, unit: bySessions ? 'sessions' as const : 'days' as const,
        endedDaysAgo: ended >= 0 ? ended : null, answer: fresh ? renewal.answer : null, answeredAt: fresh ? at.toISOString() : null,
        hasApp: Boolean(player && (player.parentId || list(player.guardianIds).length)),
      };
    }).sort((a, b) => a.left - b.left || a.name.localeCompare(b.name));
    const today = ammanDay(new Date());
    const absences = players.docs.flatMap((doc) => {
      const absence = doc.get('familyRequests.absence');
      return absence?.day >= today ? [{ id: doc.id, name: String(doc.get('name') ?? ''), day: absence.day as string, reason: String(absence.reason ?? 'other') }] : [];
    }).sort((a, b) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name));
    return NextResponse.json({ today, renewals, redemptions, absences });
  } catch (error) {
    console.error('[family-requests] load failed', error);
    return fail('The requests could not be loaded. Refresh and try again.', 503);
  }
}

export async function PATCH(request: NextRequest) {
  const user = await session(request);
  if (!user) return fail('Please sign in again.', 401);
  if (!hasSameRequestOrigin(request)) return fail('This request came from another website.', 403);
  const body = await request.json().catch(() => null);
  if (typeof body?.id !== 'string' || !['DELIVERED', 'CANCELLED'].includes(body.status)) return fail('Choose handed over or cancel.', 400);
  try {
    return (await handleRedemption(body.id, body.status, user.email)) ? NextResponse.json({ ok: true }) : fail('Someone already handled this one. The list was refreshed.', 409);
  } catch (error) {
    console.error('[family-requests] change failed', error);
    return fail('It could not be saved. Try again.', 503);
  }
}
