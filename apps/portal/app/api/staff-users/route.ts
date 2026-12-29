import { NextRequest, NextResponse } from 'next/server';
import { PORTAL_SESSION_COOKIE, portalOwnerEmails, readPortalSession } from '../../../lib/authSession';
import { getFirebaseAuth } from '../../../lib/firebase-admin';
import { hasSameRequestOrigin } from '../../../lib/requestOrigin';
import { handleStaffUsers } from '../../../../../lib/staffUsersApi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handle(request: NextRequest) {
  if (request.method !== 'GET' && !hasSameRequestOrigin(request)) return NextResponse.json({ error: 'Request rejected' }, { status: 403 });
  try {
    const session = await readPortalSession(request.cookies.get(PORTAL_SESSION_COOKIE)?.value);
    return await handleStaffUsers(request, { app: 'portal', apps: ['portal'], auth: getFirebaseAuth(), session, ownerEmails: portalOwnerEmails() });
  } catch (error) {
    console.error('[staff-users] failed', error);
    return NextResponse.json({ error: 'Users are unavailable right now. Please try again.' }, { status: 503 });
  }
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH };
