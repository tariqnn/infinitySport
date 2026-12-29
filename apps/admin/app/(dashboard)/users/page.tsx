'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { PageHero } from '../../_components/PageHero';
import { APP_HINT, APP_LABEL, formatLastSignIn, staffUsersClient, type StaffApp, type StaffRole, type StaffUser, type StaffUsers } from '../../../../../lib/staffUsersClient';
import { sendFirebasePasswordReset } from '../../../lib/firebaseWebAuth';

const EMPTY = { name: '', email: '', access: {} as StaffUser['access'] };

export default function UsersPage() {
  const [data, setData] = useState<StaffUsers | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState('');
  const [removing, setRemoving] = useState<StaffUser | null>(null);

  const load = useCallback(async () => {
    try { setData(await staffUsersClient.list()); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Users are unavailable.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function run(key: string, action: () => Promise<string>) {
    if (busy) return;
    setBusy(key); setError(''); setNotice('');
    try { setNotice(await action()); await load(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'This could not be completed.'); } finally { setBusy(''); }
  }

  const add = (event: FormEvent) => {
    event.preventDefault();
    void run('add', async () => {
      const result = await staffUsersClient.add(form);
      const name = form.name.trim(); setForm(EMPTY);
      if (!result.needsPassword) return `${name} can sign in now with the password they already use in the Infinity app.`;
      try { if (!result.emailed) await sendFirebasePasswordReset(result.email); return `${name} was added. We emailed a link to choose a password. Ask them to check the spam folder too.`; }
      catch { await load(); throw new Error(`${name} was added, but the email could not be sent. Press “Send link” next to their name.`); }
    });
  };
  const sendLink = (user: StaffUser) => run(user.uid, async () => { if (!(await staffUsersClient.sendLink(user.uid)).emailed) await sendFirebasePasswordReset(user.email); return `A password link was sent to ${user.email}.`; });
  const change = (user: StaffUser, app: StaffApp, role: string) => {
    const access = { ...user.access }; if (role) access[app] = role as StaffRole; else delete access[app];
    if (!Object.keys(access).length) { setRemoving(user); return; }
    void run(user.uid, async () => { await staffUsersClient.change(user.uid, access); return `${user.name || user.email} was updated.`; });
  };
  const remove = (user: StaffUser) => { setRemoving(null); void run(user.uid, async () => { await staffUsersClient.change(user.uid, {}); return `${user.name || user.email} can no longer sign in here.`; }); };

  const roleSelect = (app: StaffApp, value: StaffRole | undefined, onChange: (role: string) => void, label: string, disabled = false) => (
    <select aria-label={label} value={value ?? ''} disabled={disabled} onChange={event => onChange(event.target.value)} className="h-11 w-full min-w-[140px] rounded-xl border-2 !py-0 px-3 text-sm disabled:opacity-60">
      <option value="">No access</option>
      <option value="staff">Staff</option>
      {(data?.canMakeManagers || value === 'manager') && <option value="manager">Manager</option>}
    </select>
  );

  return (
    <div className="space-y-6">
      <PageHero eyebrow="Management" title="Users & Access" description="Choose who can sign in to the staff portal and to this admin console." />
      <div aria-live="polite" className="space-y-3 empty:hidden">
        {error && <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
        {notice && <p className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{notice}</p>}
      </div>
      {!data && !error && <p className="py-10 text-center text-[var(--text-muted)]">Loading users...</p>}
      {data && <>
        <section className="glass-card p-5 sm:p-6">
          <h2 className="text-xl font-bold">Add a user</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">They get an email to choose their own password. You never see it.</p>
          <form onSubmit={add} className="mt-5 grid gap-4 md:grid-cols-2">
            <label className="block text-sm font-semibold">Full name<input required maxLength={80} dir="auto" autoComplete="off" value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} className="mt-1.5 h-11 w-full rounded-xl border-2 px-3 text-base" /></label>
            <label className="block text-sm font-semibold">Email<input required type="email" maxLength={200} autoComplete="off" value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} className="mt-1.5 h-11 w-full rounded-xl border-2 px-3 text-base" /></label>
            {data.apps.map(app => <div key={app} className="block text-sm font-semibold"><span>{APP_LABEL[app]}</span><p className="mb-1.5 text-xs font-normal text-[var(--text-muted)]">{APP_HINT[app]}</p>{roleSelect(app, form.access[app], role => { const access = { ...form.access }; if (role) access[app] = role as StaffRole; else delete access[app]; setForm({ ...form, access }); }, `${APP_LABEL[app]} access`)}</div>)}
            <div className="flex flex-wrap items-center justify-between gap-4 md:col-span-2">
              <p className="max-w-xl text-sm text-[var(--text-muted)]"><strong>Staff</strong> can use everything inside. <strong>Manager</strong> can also add and remove staff.</p>
              <button type="submit" disabled={Boolean(busy) || !Object.keys(form.access).length} className="btn-primary disabled:opacity-50">{busy === 'add' ? 'Adding...' : 'Add user'}</button>
            </div>
          </form>
        </section>
        <section className="glass-card p-5 sm:p-6">
          <h2 className="text-xl font-bold">People with access</h2>
          <ul className="mt-4 divide-y divide-[var(--border-muted)]">
            {data.owners.map(email => <li key={email} className="flex flex-wrap items-center justify-between gap-3 py-4"><span className="min-w-0 break-all font-semibold">{email}</span><span className="rounded-full bg-[var(--primary-light)] px-3 py-1 text-sm font-semibold text-[var(--primary)]">Owner</span></li>)}
            {data.users.map(user => <li key={user.uid} className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <p className="font-semibold" dir="auto">{user.name || user.email}{user.self ? ' (you)' : ''}</p>
                <p className="break-all text-sm text-[var(--text-muted)]">{user.email}</p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">{user.disabled ? 'Account disabled' : user.waiting ? 'Waiting for them to choose a password' : `Last sign-in: ${formatLastSignIn(user.lastSignIn)}`}</p>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                {data.apps.map(app => <div key={app}><p className="mb-1 text-xs text-[var(--text-muted)]">{APP_LABEL[app]}</p>{roleSelect(app, user.access[app], role => change(user, app, role), `${APP_LABEL[app]} access for ${user.name || user.email}`, user.locked || Boolean(busy))}</div>)}
                <button type="button" disabled={Boolean(busy)} onClick={() => void sendLink(user)} className="h-11 rounded-xl border-2 border-[var(--border-muted)] px-4 text-sm font-semibold hover:bg-[var(--bg-card-muted)] disabled:opacity-50">Send link</button>
                {!user.locked && <button type="button" disabled={Boolean(busy)} onClick={() => setRemoving(user)} className="h-11 rounded-xl border-2 border-red-200 px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">Remove</button>}
              </div>
              {removing?.uid === user.uid && <div role="alertdialog" aria-label="Remove access" className="rounded-xl border border-red-200 bg-red-50 p-4"><p className="text-sm">Remove {user.name || user.email}? They will not be able to sign in here. Their mobile app account stays.</p><div className="mt-3 flex gap-3"><button type="button" onClick={() => remove(user)} className="h-11 rounded-xl border-2 border-red-200 px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">Yes, remove</button><button type="button" autoFocus onClick={() => setRemoving(null)} className="h-11 rounded-xl border-2 border-[var(--border-muted)] px-4 text-sm font-semibold hover:bg-[var(--bg-card-muted)] disabled:opacity-50">Keep</button></div></div>}
            </li>)}
          </ul>
          {!data.users.length && <p className="pt-4 text-sm text-[var(--text-muted)]">No staff added yet. Use the form above to add the first person.</p>}
        </section>
      </>}
    </div>
  );
}
