'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { PageHero } from '../../_components/PageHero';
import { Chip, EditorPanel, Field, PanelForm, useOpenNew } from '../../_components/ui';
import { APP_HINT, APP_LABEL, formatLastSignIn, staffUsersClient, type StaffApp, type StaffRole, type StaffUser, type StaffUsers } from '../../../../../lib/staffUsersClient';
import { sendFirebasePasswordReset } from '../../../lib/firebaseWebAuth';

const EMPTY = { name: '', email: '', access: {} as StaffUser['access'] };

export default function UsersPage() {
  const [data, setData] = useState<StaffUsers | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState('');
  const [adding, setAdding] = useState(false);
  useOpenNew(() => setAdding(true), Boolean(data));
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
      const name = form.name.trim(); setForm(EMPTY); setAdding(false);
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
    <select aria-label={label} value={value ?? ''} disabled={disabled} onChange={event => onChange(event.target.value)} className="surface-input min-w-[140px] disabled:opacity-60">
      <option value="">No access</option>
      <option value="staff">Staff</option>
      {(data?.canMakeManagers || value === 'manager') && <option value="manager">Manager</option>}
    </select>
  );

  return (
    <div className="space-y-6">
      <PageHero title="Users & access" description="Who can sign in to the staff portal and to this admin." actions={data && <button type="button" onClick={() => { setError(''); setNotice(''); setForm(EMPTY); setAdding(true); }} className="btn-primary max-sm:w-full"><Plus className="h-4 w-4" />Add a user</button>} />
      <div aria-live="polite" className="space-y-3 empty:hidden">
        {error && !adding && <p className="rounded-xl bg-red-50 p-4 text-sm font-medium text-red-700">{error}</p>}
        {notice && <p className="rounded-xl bg-emerald-50 p-4 text-sm font-medium text-emerald-800">{notice}</p>}
      </div>
      {!data && !error && <div role="status" className="h-60 animate-pulse rounded-2xl bg-slate-200/60"><span className="sr-only">Loading users</span></div>}
      {data && adding && (
        <EditorPanel title="Add a user" hint="They get an email to choose their own password. You never see it." onClose={() => setAdding(false)}>
          <PanelForm onSubmit={add} label="Add user" pending={busy === 'add'} disabled={Boolean(busy) || !Object.keys(form.access).length} error={error || undefined}>
            <Field label="Full name"><input required maxLength={80} dir="auto" autoComplete="off" value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} className="surface-input" /></Field>
            <Field label="Email"><input required type="email" maxLength={200} autoComplete="off" value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} className="surface-input" /></Field>
            {data.apps.map(app => <Field key={app} label={APP_LABEL[app]} hint={APP_HINT[app]}>{roleSelect(app, form.access[app], role => { const access = { ...form.access }; if (role) access[app] = role as StaffRole; else delete access[app]; setForm({ ...form, access }); }, `${APP_LABEL[app]} access`)}</Field>)}
            <p className="rounded-xl bg-[var(--bg-card-muted)] p-4 text-sm"><strong>Staff</strong> can use everything inside. <strong>Manager</strong> can also add and remove staff.</p>
          </PanelForm>
        </EditorPanel>
      )}
      {data && <>
        <section className="glass-card p-5 sm:p-6">
          <h2 className="text-lg font-bold">People with access</h2>
          <ul className="mt-4 divide-y divide-[var(--border-muted)]">
            {data.owners.map(email => <li key={email} className="flex flex-wrap items-center justify-between gap-3 py-4"><span className="min-w-0 break-all font-semibold">{email}</span><Chip tone="blue">Owner</Chip></li>)}
            {data.users.map(user => <li key={user.uid} className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <p className="font-semibold" dir="auto">{user.name || user.email}{user.self ? ' (you)' : ''}</p>
                <p className="break-all text-sm text-[var(--text-muted)]">{user.email}</p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">{user.disabled ? 'Account disabled' : user.waiting ? 'Waiting for them to choose a password' : `Last sign-in: ${formatLastSignIn(user.lastSignIn)}`}</p>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                {data.apps.map(app => <div key={app}><p className="mb-1 text-xs text-[var(--text-muted)]">{APP_LABEL[app]}</p>{roleSelect(app, user.access[app], role => change(user, app, role), `${APP_LABEL[app]} access for ${user.name || user.email}`, user.locked || Boolean(busy))}</div>)}
                <button type="button" disabled={Boolean(busy)} onClick={() => void sendLink(user)} className="btn-secondary">Send link</button>
                {!user.locked && <button type="button" disabled={Boolean(busy)} onClick={() => setRemoving(user)} className="btn-secondary !text-red-700">Remove</button>}
              </div>
              {removing?.uid === user.uid && <div role="alertdialog" aria-label="Remove access" className="rounded-xl border border-red-200 bg-red-50 p-4"><p className="text-sm">Remove {user.name || user.email}? They will not be able to sign in here. Their mobile app account stays.</p><div className="mt-3 flex gap-3"><button type="button" onClick={() => remove(user)} className="btn-secondary !text-red-700">Yes, remove</button><button type="button" autoFocus onClick={() => setRemoving(null)} className="btn-secondary">Keep</button></div></div>}
            </li>)}
          </ul>
          {!data.users.length && <p className="pt-4 text-sm text-[var(--text-muted)]">No staff added yet. Press “Add a user” to add the first person.</p>}
        </section>
      </>}
    </div>
  );
}
