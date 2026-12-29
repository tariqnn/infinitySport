export type StaffRole = 'staff' | 'manager';
export type StaffApp = 'portal' | 'admin';
export type StaffUser = { uid: string; email: string; name: string; access: Partial<Record<StaffApp, StaffRole>>; waiting: boolean; disabled: boolean; lastSignIn: string | null; self: boolean; locked: boolean };
export type StaffUsers = { owners: string[]; users: StaffUser[]; canMakeManagers: boolean; apps: StaffApp[] };
export const APP_LABEL: Record<StaffApp, string> = { portal: 'Portal', admin: 'Admin console' };
export const APP_HINT: Record<StaffApp, string> = { portal: 'Bookings, registrations, videos and money', admin: 'Website content, offers and events' };

async function call<T>(method: string, body?: unknown): Promise<T> {
  const response = await fetch('/api/staff-users', { method, cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'This could not be completed. Please try again.');
  return result as T;
}
export const staffUsersClient = {
  list: () => call<StaffUsers>('GET'),
  add: (data: { email: string; name: string; access: StaffUser['access'] }) => call<{ email: string; needsPassword: boolean; emailed: boolean }>('POST', data),
  sendLink: (uid: string) => call<{ emailed: boolean }>('PUT', { uid }),
  change: (uid: string, access: StaffUser['access']) => call<{ ok: true }>('PATCH', { uid, access }),
};
export const formatLastSignIn = (value: string | null) => value ? new Date(value).toLocaleString('en-GB', { timeZone: 'Asia/Amman', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Never';
