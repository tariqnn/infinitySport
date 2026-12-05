import { NextRequest, NextResponse } from 'next/server';
import { getFirebaseAuth, getFirestore } from '../../../../../lib/firebase-admin';
import { getLocalPortalStaffContext } from '../../../../../lib/localPortalAccess';

export const dynamic = 'force-dynamic';
const CATEGORIES = new Set(['general', 'training', 'competition', 'meeting', 'maintenance']);

async function staffContext(request: NextRequest) {
  const localContext = getLocalPortalStaffContext();
  if (localContext) return localContext;
  const match = (request.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i);
  if (!match) return { error: 'Sign in with a staff account.', status: 401 as const };
  let uid: string;
  try { uid = (await getFirebaseAuth().verifyIdToken(match[1])).uid; }
  catch { return { error: 'Your staff session expired. Sign in again.', status: 401 as const }; }
  const firestore = getFirestore();
  const [user, companyLink] = await Promise.all([
    firestore.collection('users').doc(uid).get(),
    firestore.collection('portalStaffCompanies').doc(uid).get(),
  ]);
  const role = String(user.data()?.role || '').toLowerCase();
  if (!user.exists || !['admin', 'staff'].includes(role)) {
    return { error: 'Calendar access is limited to portal administrators and staff.', status: 403 as const };
  }
  const companyId = String(user.data()?.companyId || companyLink.data()?.companyId || '').trim();
  if (!companyId) return { error: 'This staff account is not linked to a portal company.', status: 403 as const };
  return { uid, companyId, firestore };
}

function parseEvent(input: Record<string, unknown>) {
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  const rawDate = typeof input.date === 'string' ? input.date.trim() : '';
  const parsedDate = new Date(rawDate);
  const description = typeof input.description === 'string' ? input.description.trim() : '';
  const location = typeof input.location === 'string' ? input.location.trim() : '';
  const category = typeof input.category === 'string' ? input.category : 'general';
  if (!title || title.length > 180 || !rawDate || Number.isNaN(parsedDate.getTime())) {
    return { error: 'Enter an event title and a valid date and time.' };
  }
  if (description.length > 2000 || location.length > 160 || !CATEGORIES.has(category)) {
    return { error: 'Check the event description, location, and category.' };
  }
  return { value: { title, date: parsedDate.toISOString(), description, location, category } };
}

type RouteParams = { params: Promise<{ eventId: string }> };

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const context = await staffContext(request);
  if ('error' in context) return NextResponse.json({ error: context.error }, { status: context.status });
  const { eventId } = await params;
  try {
    const ref = context.firestore.collection('portalCalendarEvents').doc(eventId);
    const current = await ref.get();
    if (!current.exists || current.data()?.companyId !== context.companyId) {
      return NextResponse.json({ error: 'Event was not found.' }, { status: 404 });
    }
    const body = await request.json() as { event?: Record<string, unknown> };
    const parsed = parseEvent(body.event || {});
    if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    await ref.set({ ...parsed.value, updatedBy: context.uid, updatedAt: new Date() }, { merge: true });
    const saved = await ref.get();
    return NextResponse.json({ event: { ...saved.data(), id: ref.id } });
  } catch {
    return NextResponse.json({ error: 'Could not update calendar event.' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  const context = await staffContext(request);
  if ('error' in context) return NextResponse.json({ error: context.error }, { status: context.status });
  const { eventId } = await params;
  try {
    const ref = context.firestore.collection('portalCalendarEvents').doc(eventId);
    const current = await ref.get();
    if (!current.exists || current.data()?.companyId !== context.companyId) {
      return NextResponse.json({ error: 'Event was not found.' }, { status: 404 });
    }
    await ref.delete();
    return NextResponse.json({ deleted: true });
  } catch {
    return NextResponse.json({ error: 'Could not delete calendar event.' }, { status: 500 });
  }
}
