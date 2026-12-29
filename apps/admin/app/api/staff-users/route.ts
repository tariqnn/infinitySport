import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, adminOwnerEmails, readAdminSession } from '../../../lib/authSession';
import { getFirebaseAuth } from '../../../lib/firebase-admin';
import { hasSameRequestOrigin } from '../../../lib/requestOrigin';
import { handleStaffUsers } from '../../../../../lib/staffUsersApi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handle(request: NextRequest) {
  if (request.method !== 'GET' && !hasSameRequestOrigin(request)) return NextResponse.json({ error: 'Request rejected' }, { status: 403 });
  try {
    const session = await readAdminSession(request.cookies.get(ADMIN_SESSION_COOKIE)?.value);
    return await handleStaffUsers(request, { app: 'admin', apps: ['portal', 'admin'], auth: getFirebaseAuth(), session, ownerEmails: adminOwnerEmails() });
  } catch (error) {
    console.error('[staff-users] failed', error);
    return NextResponse.json({ error: 'Users are unavailable right now. Please try again.' }, { status: 503 });
  }
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH };
