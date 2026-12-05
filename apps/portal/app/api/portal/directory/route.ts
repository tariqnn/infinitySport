import { NextRequest, NextResponse } from 'next/server';
import { getFirebaseAuth, getFirestore } from '../../../../lib/firebase-admin';
import { getLocalPortalStaffContext } from '../../../../lib/localPortalAccess';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const localContext = getLocalPortalStaffContext();
  if (localContext) {
    if ('error' in localContext) {
      return NextResponse.json({ error: localContext.error }, { status: localContext.status });
    }
    try {
      const snapshot = await localContext.firestore
        .collection('portalCoaches')
        .where('companyId', '==', localContext.companyId)
        .get();
      const entries = snapshot.docs
        .map((doc) => ({ ...doc.data(), id: doc.id } as Record<string, unknown>))
        .filter((coach) => coach.isActive !== false && String(coach.status || '').toUpperCase() !== 'INACTIVE')
        .map((coach) => ({
          id: coach.id,
          fullName: coach.name || [coach.firstName, coach.lastName].filter(Boolean).join(' '),
          roleTitle: coach.specialty || 'Coach',
          department: 'Coaching',
          email: coach.email || '',
          phone: coach.phone || '',
          status: coach.status || 'ACTIVE',
        }));
      entries.sort((a, b) => String(a.fullName || '').localeCompare(String(b.fullName || '')));
      return NextResponse.json({ entries });
    } catch {
      return NextResponse.json({ error: 'Could not load the company directory.' }, { status: 500 });
    }
  }
  const match = (request.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i);
  if (!match) return NextResponse.json({ error: 'Sign in with a staff account.' }, { status: 401 });
  let uid: string;
  try { uid = (await getFirebaseAuth().verifyIdToken(match[1])).uid; }
  catch { return NextResponse.json({ error: 'Your staff session expired. Sign in again.' }, { status: 401 }); }
  try {
    const db = getFirestore();
    const [user, link] = await Promise.all([db.collection('users').doc(uid).get(), db.collection('portalStaffCompanies').doc(uid).get()]);
    const role = String(user.data()?.role || '').toLowerCase();
    if (!user.exists || !['admin', 'staff'].includes(role)) return NextResponse.json({ error: 'Directory access is limited to portal administrators and staff.' }, { status: 403 });
    const companyId = String(user.data()?.companyId || link.data()?.companyId || '').trim();
    if (!companyId) return NextResponse.json({ error: 'This staff account is not linked to a portal company.' }, { status: 403 });
    const snapshot = await db.collection('portalCoaches').where('companyId', '==', companyId).get();
    const rows: Array<Record<string, unknown>> = snapshot.docs
      .map((doc) => ({ ...doc.data(), id: doc.id } as Record<string, unknown>));
    const entries = rows
      .filter((coach) => coach.isActive !== false && String(coach.status || '').toUpperCase() !== 'INACTIVE')
      .map((coach) => ({
        id: coach.id,
        fullName: coach.name || [coach.firstName, coach.lastName].filter(Boolean).join(' '),
        roleTitle: coach.specialty || 'Coach',
        department: 'Coaching',
        email: coach.email || '',
        phone: coach.phone || '',
        status: coach.status || 'ACTIVE',
      }));
    entries.sort((a, b) => String(a.fullName || '').localeCompare(String(b.fullName || '')));
    return NextResponse.json({ entries });
  } catch {
    return NextResponse.json({ error: 'Could not load the company directory.' }, { status: 500 });
  }
}
