import { NextRequest, NextResponse } from 'next/server';
import { getFirebaseAuth, getFirestore } from '../../../../lib/firebase-admin';
import { getLocalPortalStaffContext } from '../../../../lib/localPortalAccess';

export const dynamic = 'force-dynamic';

const DEFAULT_SETTINGS = {
  timezone: 'Asia/Amman',
  bookingWindowDays: 30,
  notifyEmail: '',
};

async function staffContext(request: NextRequest) {
  const localContext = getLocalPortalStaffContext();
  if (localContext) return localContext;
  const match = (request.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i);
  if (!match) return { error: 'Sign in with a staff account.', status: 401 as const };
  let uid: string;
  try {
    uid = (await getFirebaseAuth().verifyIdToken(match[1])).uid;
  } catch {
    return { error: 'Your staff session expired. Sign in again.', status: 401 as const };
  }
  const firestore = getFirestore();
  const [user, companyLink] = await Promise.all([
    firestore.collection('users').doc(uid).get(),
    firestore.collection('portalStaffCompanies').doc(uid).get(),
  ]);
  const role = String(user.data()?.role || '').toLowerCase();
  if (!user.exists || !['admin', 'staff'].includes(role)) {
    return { error: 'Settings access is limited to portal administrators and staff.', status: 403 as const };
  }
  const companyId = String(user.data()?.companyId || companyLink.data()?.companyId || '').trim();
  if (!companyId) return { error: 'This staff account is not linked to a portal company.', status: 403 as const };
  return { uid, companyId, firestore };
}

export async function GET(request: NextRequest) {
  const context = await staffContext(request);
  if ('error' in context) return NextResponse.json({ error: context.error }, { status: context.status });
  try {
    const snapshot = await context.firestore.collection('portalCompanySettings').doc(context.companyId).get();
    return NextResponse.json({ settings: { ...DEFAULT_SETTINGS, ...snapshot.data() } });
  } catch {
    return NextResponse.json({ error: 'Could not load company settings.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const context = await staffContext(request);
  if ('error' in context) return NextResponse.json({ error: context.error }, { status: context.status });
  try {
    const body = await request.json() as { settings?: Record<string, unknown> };
    const input = body.settings || {};
    const timezone = typeof input.timezone === 'string' ? input.timezone.trim() : '';
    const notifyEmail = typeof input.notifyEmail === 'string' ? input.notifyEmail.trim() : '';
    const bookingWindowDays = Number(input.bookingWindowDays);
    if (!timezone || timezone.length > 80 || !Number.isInteger(bookingWindowDays) || bookingWindowDays < 1 || bookingWindowDays > 365) {
      return NextResponse.json({ error: 'Enter a timezone and a booking window from 1 to 365 days.' }, { status: 400 });
    }
    if (notifyEmail.length > 254 || (notifyEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(notifyEmail))) {
      return NextResponse.json({ error: 'Enter a valid notification email address.' }, { status: 400 });
    }
    const ref = context.firestore.collection('portalCompanySettings').doc(context.companyId);
    const existing = await ref.get();
    const saved = {
      timezone,
      bookingWindowDays,
      notifyEmail,
      companyId: context.companyId,
      ...(existing.exists ? {} : { createdBy: context.uid, createdAt: new Date() }),
      updatedBy: context.uid,
      updatedAt: new Date(),
    };
    await ref.set(saved, { merge: true });
    return NextResponse.json({ settings: saved });
  } catch {
    return NextResponse.json({ error: 'Could not save company settings.' }, { status: 500 });
  }
}
