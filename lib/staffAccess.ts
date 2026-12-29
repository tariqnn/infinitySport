import type { auth as FirebaseAuth } from 'firebase-admin';

/**
 * Who may sign in to the portal and the admin console.
 * Owners come from the server settings and cannot be changed on the Users page.
 * Everyone else is stored as a Firebase custom claim, which only the server can write.
 */
export type StaffApp = 'portal' | 'admin';
export type StaffRole = 'staff' | 'manager';
export type StaffAccess = Partial<Record<StaffApp, StaffRole>>;
type Auth = FirebaseAuth.Auth;

const CLAIM = 'infinityAccess';
const CHECK_MS = 60_000;
const STALE_MS = 10 * 60_000;
const cache = new Map<string, { access: StaffAccess; at: number }>();

export function readAccess(claims: Record<string, unknown> | undefined): StaffAccess {
  const raw = claims?.[CLAIM] as Record<string, unknown> | undefined; const access: StaffAccess = {};
  for (const app of ['portal', 'admin'] as const) if (raw?.[app] === 'staff' || raw?.[app] === 'manager') access[app] = raw[app] as StaffRole;
  return access;
}

export async function loadAccess(auth: Auth, uid: string): Promise<StaffAccess> {
  const user = await auth.getUser(uid);
  const access = user.disabled || !user.emailVerified ? {} : readAccess(user.customClaims);
  cache.set(uid, { access, at: Date.now() });
  return access;
}

/** Used on every request, so removing someone takes effect within a minute. */
export async function currentRole(getAuth: () => Auth | Promise<Auth>, uid: string, app: StaffApp): Promise<StaffRole | null> {
  const saved = cache.get(uid); const age = saved ? Date.now() - saved.at : Infinity;
  if (saved && age < CHECK_MS) return saved.access[app] ?? null;
  try { return (await loadAccess(await getAuth(), uid))[app] ?? null; } catch (error: any) {
    if (error?.code !== 'auth/user-not-found' && saved && age < STALE_MS) return saved.access[app] ?? null;
    return null;
  }
}

export async function writeAccess(auth: Auth, uid: string, access: StaffAccess) {
  const user = await auth.getUser(uid); const claims: Record<string, unknown> = { ...(user.customClaims ?? {}) };
  if (Object.keys(access).length) claims[CLAIM] = access; else delete claims[CLAIM];
  await auth.setCustomUserClaims(uid, claims);
  cache.delete(uid);
}
