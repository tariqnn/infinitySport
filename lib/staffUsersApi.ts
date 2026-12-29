import type { auth as FirebaseAuth } from 'firebase-admin';
import { sendPasswordEmail } from './accountEmail';
import { loadAccess, readAccess, writeAccess, type StaffAccess, type StaffApp, type StaffRole } from './staffAccess';

type Options = {
  app: StaffApp;
  /** The portal can only give portal access. The admin console can give both. */
  apps: StaffApp[];
  auth: FirebaseAuth.Auth;
  session: { email: string; uid?: string } | null;
  ownerEmails: string[];
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
// The shared guest login of the mobile app is used by many families.
const BLOCKED = new Set(['guest.access@infinitytrack.app']);
const isRole = (value: unknown): value is StaffRole => value === 'staff' || value === 'manager';

export async function handleStaffUsers(request: Request, { app, apps, auth, session, ownerEmails }: Options): Promise<Response> {
  if (!session) return json({ error: 'Authentication required' }, 401);
  const owner = !session.uid;
  const manager = owner || (await loadAccess(auth, session.uid!).catch(() => ({} as StaffAccess)))[app] === 'manager';
  if (!manager) return json({ error: 'Only a manager can see and add users.', forbidden: true }, 403);

  if (request.method === 'GET') {
    const users: unknown[] = []; let token: string | undefined;
    do {
      const page = await auth.listUsers(1000, token);
      for (const user of page.users) {
        const access = readAccess(user.customClaims); const visible: StaffAccess = {};
        for (const key of apps) if (access[key]) visible[key] = access[key];
        const email = user.email?.toLowerCase() ?? '';
        if (!Object.keys(visible).length || ownerEmails.includes(email)) continue;
        users.push({ uid: user.uid, email, name: user.displayName ?? '', access: visible, waiting: !user.emailVerified, disabled: user.disabled, lastSignIn: user.metadata.lastSignInTime || null, self: user.uid === session.uid, locked: user.uid === session.uid || (!owner && Object.values(access).includes('manager')) });
      }
      token = page.pageToken;
    } while (token);
    return json({ owners: ownerEmails, users, canMakeManagers: owner, apps });
  }

  const body = await request.json().catch(() => null) as { uid?: unknown; email?: unknown; name?: unknown; access?: Record<string, unknown> } | null;
  if (!body || typeof body !== 'object') return json({ error: 'The request was not valid.' }, 400);
  const wanted: StaffAccess = {};
  for (const key of apps) {
    const value = body.access?.[key];
    if (value === undefined || value === null || value === '') continue;
    if (!isRole(value)) return json({ error: 'The access level is not valid.' }, 400);
    wanted[key] = value;
  }

  if (request.method === 'POST') {
    const email = String(body.email ?? '').trim().toLowerCase(); const name = String(body.name ?? '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return json({ error: 'Enter a valid email address.' }, 400);
    if (!name || name.length > 80) return json({ error: 'Enter the person’s name (up to 80 characters).' }, 400);
    if (!Object.keys(wanted).length) return json({ error: 'Choose what this person can open.' }, 400);
    if (ownerEmails.includes(email)) return json({ error: 'This person is already an owner.' }, 409);
    if (BLOCKED.has(email)) return json({ error: 'This is the shared guest login and cannot be given staff access.' }, 400);
    if (!owner && Object.values(wanted).includes('manager')) return json({ error: 'Only an owner can make someone a manager.' }, 403);
    let user: FirebaseAuth.UserRecord | null = null;
    try { user = await auth.getUserByEmail(email); } catch (error: any) { if (error?.code !== 'auth/user-not-found') throw error; }
    if (user?.disabled) return json({ error: 'This account is disabled in Firebase.' }, 409);
    const existing = readAccess(user?.customClaims);
    if (apps.some(key => existing[key])) return json({ error: 'This person already has access. Change it in the list below.' }, 409);
    // No password is set here: the person chooses one from the email link.
    const existed = Boolean(user);
    if (!user) user = await auth.createUser({ email, displayName: name, emailVerified: false });
    await writeAccess(auth, user.uid, { ...existing, ...wanted });
    const needsPassword = !user.emailVerified;
    return json({ ok: true, email, existed, needsPassword, emailed: needsPassword && await sendPasswordEmail(auth, { name, email }) });
  }

  // Sends the password link again, only to people who already have access here.
  if (request.method === 'PUT') {
    const uid = String(body.uid ?? ''); if (!uid || uid.length > 128) return json({ error: 'Choose a user.' }, 400);
    let user: FirebaseAuth.UserRecord;
    try { user = await auth.getUser(uid); } catch { return json({ error: 'This user was not found.' }, 404); }
    const existing = readAccess(user.customClaims);
    if (!user.email || !apps.some(key => existing[key])) return json({ error: 'This person has no staff access. Add them first.' }, 404);
    return json({ ok: true, emailed: await sendPasswordEmail(auth, { name: user.displayName ?? '', email: user.email }) });
  }

  if (request.method === 'PATCH') {
    const uid = String(body.uid ?? ''); if (!uid || uid.length > 128) return json({ error: 'Choose a user.' }, 400);
    let user: FirebaseAuth.UserRecord;
    try { user = await auth.getUser(uid); } catch { return json({ error: 'This user was not found.' }, 404); }
    if (uid === session.uid) return json({ error: 'You cannot change your own access.' }, 403);
    if (ownerEmails.includes(user.email?.toLowerCase() ?? '')) return json({ error: 'Owners cannot be changed here.' }, 403);
    const existing = readAccess(user.customClaims);
    if (!apps.some(key => existing[key])) return json({ error: 'This person has no staff access. Add them first.' }, 404);
    if (!owner && [...Object.values(existing), ...Object.values(wanted)].includes('manager')) return json({ error: 'Only an owner can change a manager.' }, 403);
    const next: StaffAccess = { ...existing };
    for (const key of apps) if (wanted[key]) next[key] = wanted[key]; else delete next[key];
    // Only staff access is removed. The person's mobile app account stays as it is.
    await writeAccess(auth, uid, next);
    return json({ ok: true });
  }
  return json({ error: 'Not allowed' }, 405);
}
