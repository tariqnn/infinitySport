import { NextRequest, NextResponse } from 'next/server';
import { getFirebaseAuth, getFirestore } from '../../../../lib/firebase-admin';
import { getLocalPortalStaffContext } from '../../../../lib/localPortalAccess';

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
  return { value: {
    title,
    date: parsedDate.toISOString(),
    description,
    location,
    category,
  } };
}

export async function GET(request: NextRequest) {
  const context = await staffContext(request);
  if ('error' in context) return NextResponse.json({ error: context.error }, { status: context.status });
  try {
    const snapshot = await context.firestore.collection('portalCalendarEvents')
      .where('companyId', '==', context.companyId).get();
    const events: Array<Record<string, unknown>> = snapshot.docs.map((doc) => ({ ...doc.data(), id: doc.id }));
    events.sort((a, b) => String(a.date).localeCompare(String(b.date)));
    return NextResponse.json({ events });
  } catch {
    return NextResponse.json({ error: 'Could not load calendar events.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const context = await staffContext(request);
  if ('error' in context) return NextResponse.json({ error: context.error }, { status: context.status });
  try {
    const body = await request.json() as { event?: Record<string, unknown> };
    const parsed = parseEvent(body.event || {});
    if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const ref = context.firestore.collection('portalCalendarEvents').doc();
    const now = new Date();
    const event = {
      ...parsed.value,
      id: ref.id,
      companyId: context.companyId,
      createdBy: context.uid,
      createdAt: now,
      updatedBy: context.uid,
      updatedAt: now,
    };
    await ref.set(event);
    return NextResponse.json({ event });
  } catch {
    return NextResponse.json({ error: 'Could not create calendar event.' }, { status: 500 });
  }
}
