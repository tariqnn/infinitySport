'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Button, PageHeader } from '../_components/ui';

type Reach = { families: number; phones: number };
type Data = {
  everyone: Reach;
  groups: Array<Reach & { name: string; players: number; notLinked: number }>;
  players: Array<Reach & { id: string; name: string; group: string }>;
  history: Array<{ id: string; title: string; body: string; audience: string; sender: string; askReply: boolean; sentAt: string | null; families: number; seen: number; coming: number }>;
};
type Scope = 'all' | 'group' | 'player';

const FIELD = 'mt-1.5 w-full rounded-xl border border-ui-border bg-[#0f1826] px-3 text-base text-ui-textPrimary focus:outline-none focus:ring-2 focus:ring-brand-tealAccent/50';
const PANEL = 'rounded-2xl border border-ui-border bg-ui-surface p-5 text-ui-textPrimary sm:p-6';
const KINDS = [
  { value: 'event', label: 'Event', hint: 'A game, camp or meeting' },
  { value: 'change', label: 'Change', hint: 'A new time, place or plan' },
  { value: 'praise', label: 'Good news', hint: 'A win or a thank you' },
];
const EMPTY = { title: '', body: '', titleAr: '', bodyAr: '', kind: 'event', askReply: false };
const many = (count: number, one: string, more: string) => `${count} ${count === 1 ? one : more}`;
const when = (iso: string | null) => (iso ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Amman' }).format(new Date(iso)) : '');

export default function NotificationsPage() {
  const [data, setData] = useState<Data | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [scope, setScope] = useState<Scope>('all');
  const [target, setTarget] = useState('');
  const [arabic, setArabic] = useState(false);
  const [id, setId] = useState('');
  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/portal/notifications', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setData(result);
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : 'Could not load this page. Refresh and try again.');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const reach = useMemo<Reach | null>(() => {
    if (!data) return null;
    if (scope === 'all') return data.everyone;
    return (scope === 'group' ? data.groups.find((group) => group.name === target) : data.players.find((player) => player.id === target)) ?? null;
  }, [data, scope, target]);
  const group = scope === 'group' ? data?.groups.find((item) => item.name === target) : undefined;
  const targetName = scope === 'all' ? 'everyone' : scope === 'group' ? target : data?.players.find((player) => player.id === target)?.name ?? '';

  const edit = (change: Partial<typeof EMPTY>) => { setForm({ ...form, ...change }); setChecking(false); };
  const choose = (next: Scope) => { setScope(next); setTarget(''); setChecking(false); };

  function review(event: FormEvent) {
    event.preventDefault();
    setError(''); setNotice('');
    // One id per message, so sending again after a lost connection cannot send it twice.
    setId(crypto.randomUUID());
    setChecking(true);
  }

  async function send() {
    if (sending || !reach) return;
    setSending(true); setError('');
    try {
      const response = await fetch('/api/portal/notifications', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...form, ...(arabic ? {} : { titleAr: '', bodyAr: '' }), id, scope, target, expectedFamilies: reach.families }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 409) { setChecking(false); await load(); }
        throw new Error(result.error);
      }
      setNotice(`Sent to ${many(result.families, 'family', 'families')}. ${many(result.phones, 'phone gets', 'phones get')} a notification now.`);
      setForm(EMPTY); setArabic(false); setChecking(false);
      await load();
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : 'It could not be sent. Check your connection and press Send again.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Notifications" subtitle="Send a message to families in the Infinity Sports app." />
      <div aria-live="polite" className="space-y-3 empty:hidden">
        {error && <p className="rounded-xl border border-ui-danger/40 bg-ui-danger/10 p-4 text-sm text-ui-danger">{error}</p>}
        {notice && <p className="rounded-xl border border-ui-success/40 bg-ui-success/10 p-4 text-sm text-ui-success">{notice}</p>}
      </div>
      {!data && !error && <p className="py-10 text-center text-ui-textMuted">Loading families...</p>}
      {data && <>
        <section className={PANEL}>
          <h2 className="text-xl font-bold">New notification</h2>
          <form onSubmit={review} className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-5">
              <fieldset>
                <legend className="text-sm font-semibold">Send to</legend>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {([['all', 'Everyone'], ['group', 'A package'], ['player', 'One player']] as const).map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={scope === value} onClick={() => choose(value)} className={`h-11 rounded-xl border px-2 text-sm font-semibold ${scope === value ? 'border-brand-tealAccent bg-brand-tealAccent/15 text-brand-tealAccent' : 'border-ui-border hover:bg-white/10'}`}>{label}</button>
                  ))}
                </div>
                {scope === 'group' && <select aria-label="Package" required value={target} onChange={(event) => { setTarget(event.target.value); setChecking(false); }} className={`${FIELD} mt-3 h-11`}>
                  <option value="">Choose a package</option>
                  {data.groups.map((group) => <option key={group.name} value={group.name} disabled={!group.families}>{group.name} ({group.families ? many(group.families, 'family', 'families') : 'no app accounts'})</option>)}
                </select>}
                {scope === 'player' && <select aria-label="Player" required value={target} onChange={(event) => { setTarget(event.target.value); setChecking(false); }} className={`${FIELD} mt-3 h-11`}>
                  <option value="">Choose a player</option>
                  {data.players.map((player) => <option key={player.id} value={player.id} disabled={!player.families}>{player.name}{player.group ? `, ${player.group}` : ''}{player.families ? '' : ' (no app account)'}</option>)}
                </select>}
                {reach && <p className="mt-2 text-sm text-ui-textMuted">This reaches {many(reach.families, 'family', 'families')} with an app account. {many(reach.phones, 'phone', 'phones')} can get a notification now. The others see the message when they open the app.</p>}
                {scope === 'group' && <p className="mt-2 text-sm text-ui-textMuted">Players with an active registration get it. Frozen players do not.</p>}
                {scope === 'group' && Boolean(group?.notLinked) && <p className="mt-2 text-sm text-amber-300">{many(group!.notLinked, 'registration is', 'registrations are')} not linked to an app player, so {group!.notLinked === 1 ? 'that family' : 'those families'} will not get it. Link them in Registrations, under Upload videos.</p>}
              </fieldset>
              <label className="block text-sm font-semibold">Type
                <select value={form.kind} onChange={(event) => edit({ kind: event.target.value })} className={`${FIELD} h-11`}>
                  {KINDS.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}: {kind.hint}</option>)}
                </select>
              </label>
              <label className="block text-sm font-semibold">Title
                <input required maxLength={80} dir="auto" value={form.title} onChange={(event) => edit({ title: event.target.value })} className={`${FIELD} h-11`} />
              </label>
              <label className="block text-sm font-semibold">Message
                <textarea required maxLength={1000} rows={4} dir="auto" value={form.body} onChange={(event) => edit({ body: event.target.value })} className={`${FIELD} py-2.5`} />
              </label>
              <label className="flex min-h-[44px] items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={arabic} onChange={(event) => { setArabic(event.target.checked); setChecking(false); }} className="h-5 w-5 accent-[#25c8c0]" />Add an Arabic version for families who use the app in Arabic</label>
              {arabic && <>
                <label className="block text-sm font-semibold">Arabic title
                  <input required maxLength={80} dir="rtl" lang="ar" value={form.titleAr} onChange={(event) => edit({ titleAr: event.target.value })} className={`${FIELD} h-11`} />
                </label>
                <label className="block text-sm font-semibold">Arabic message
                  <textarea required maxLength={1000} rows={4} dir="rtl" lang="ar" value={form.bodyAr} onChange={(event) => edit({ bodyAr: event.target.value })} className={`${FIELD} py-2.5`} />
                </label>
                <p className="text-sm text-ui-textMuted">The phone notification shows the first title and message. Inside the app, each family sees their own language.</p>
              </>}
              {form.kind === 'event' && <label className="flex min-h-[44px] items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={form.askReply} onChange={(event) => edit({ askReply: event.target.checked })} className="h-5 w-5 accent-[#25c8c0]" />Ask families if they are coming</label>}
            </div>
            <div className="space-y-4">
              <div>
                <p className="text-sm font-semibold">On the phone</p>
                <div className="mt-1.5 rounded-2xl bg-[#e9edf5] p-4 text-[#0b1730]">
                  <p className="text-xs font-semibold text-[#4a5872]">Infinity Sports, now</p>
                  <p dir="auto" className="mt-1.5 break-words font-bold">{form.title.trim() || 'Your title'}</p>
                  <p dir="auto" className="mt-0.5 line-clamp-4 whitespace-pre-line break-words text-sm">{form.body.trim().slice(0, 180) || 'Your message'}</p>
                </div>
              </div>
              {!checking && <Button type="submit" className="w-full" disabled={!reach?.families}>Check and send</Button>}
              {checking && reach && <div role="alertdialog" aria-label="Send this notification" className="rounded-xl border border-brand-tealAccent/50 bg-brand-tealAccent/10 p-4">
                <p className="text-sm">Send this to <strong dir="auto">{targetName}</strong>: {many(reach.families, 'family', 'families')}? It can&apos;t be taken back.</p>
                <div className="mt-3 flex gap-3">
                  <Button type="button" size="sm" isLoading={sending} loadingLabel="Sending" disabled={sending} onClick={() => void send()}>Send now</Button>
                  <Button type="button" size="sm" variant="secondary" disabled={sending} onClick={() => setChecking(false)}>Not yet</Button>
                </div>
              </div>}
            </div>
          </form>
        </section>
        <section className={PANEL}>
          <h2 className="text-xl font-bold">Sent before</h2>
          {!data.history.length && <p className="mt-3 text-sm text-ui-textMuted">Nothing sent yet. Messages from the portal and from coaches will show here.</p>}
          <ul className="mt-2 divide-y divide-white/10">
            {data.history.map((item) => <li key={item.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
              <div className="min-w-0">
                <p dir="auto" className="break-words font-semibold">{item.title}</p>
                <p dir="auto" className="mt-0.5 line-clamp-2 break-words text-sm text-ui-textMuted">{item.body}</p>
                <p className="mt-1.5 text-xs text-ui-textMuted">{when(item.sentAt)}, to {item.audience === 'all' ? 'everyone' : item.audience}{item.sender ? `, from ${item.sender}` : ''}</p>
              </div>
              <p className="shrink-0 text-sm font-semibold tabular-nums">{item.seen} of {item.families} opened it{item.askReply ? `, ${item.coming} coming` : ''}</p>
            </li>)}
          </ul>
        </section>
      </>}
    </div>
  );
}
