'use client';

import { type FormEvent, useEffect, useState } from 'react';
import { Button, Card, CardBody, PageHeader } from '../_components/ui';

type CalendarEvent = {
  id: string;
  title: string;
  date: string;
  description?: string;
  location?: string;
  category: 'general' | 'training' | 'competition' | 'meeting' | 'maintenance';
};

type EventForm = Omit<CalendarEvent, 'id'>;
const API_KEY = 'AIzaSyD9zXb_5drVmFPNPxqD14awK02DgspcWH8';
const CATEGORIES: EventForm['category'][] = ['general', 'training', 'competition', 'meeting', 'maintenance'];
const EMPTY_FORM: EventForm = { title: '', date: '', description: '', location: '', category: 'general' };

function authUrl(path: string) {
  const emulatorHost = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST;
  return `${emulatorHost ? `http://${emulatorHost}` : 'https://identitytoolkit.googleapis.com'}/v1/${path}?key=${API_KEY}`;
}

function toLocalDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function prettyDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

async function requestEvents(token: string): Promise<CalendarEvent[]> {
  const response = await fetch('/api/portal/calendar', {
    headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || 'Could not load calendar events.');
  return Array.isArray(payload.events) ? payload.events as CalendarEvent[] : [];
}

export default function CalendarPage() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [token, setToken] = useState('');
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [dataError, setDataError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<EventForm>(EMPTY_FORM);

  useEffect(() => {
    const saved = sessionStorage.getItem('portalStaffIdToken') || '';
    if (saved) setToken(saved);
    setAuthReady(true);
  }, []);

  useEffect(() => {
    if (!token) return;
    const reload = () => {
      if (document.visibilityState !== 'visible') return;
      void requestEvents(token).then(setEvents).then(() => setDataError('')).catch((error) => {
        setDataError(error instanceof Error ? error.message : 'Could not load calendar events.');
      });
    };
    reload();
    window.addEventListener('focus', reload);
    const timer = window.setInterval(reload, 60_000);
    return () => {
      window.removeEventListener('focus', reload);
      window.clearInterval(timer);
    };
  }, [token]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setAuthError('');
    try {
      const response = await fetch(authUrl('accounts:signInWithPassword'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password, returnSecureToken: true }),
      });
      const payload = await response.json();
      if (!response.ok || typeof payload.idToken !== 'string') throw new Error('Email or password is incorrect.');
      const rows = await requestEvents(payload.idToken);
      sessionStorage.setItem('portalStaffIdToken', payload.idToken);
      setToken(payload.idToken);
      setEvents(rows);
      setPassword('');
    } catch (error) {
      setAuthError(error instanceof Error && error.message.toLowerCase().includes('calendar access')
        ? error.message
        : 'Email or password is incorrect, or this account is not authorized for the team calendar.');
    } finally {
      setBusy(false);
    }
  }

  function openCreate() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, date: toLocalDateTime(new Date(Date.now() + 60 * 60_000).toISOString()) });
    setEditorOpen(true);
  }

  function openEdit(event: CalendarEvent) {
    setEditingId(event.id);
    setForm({ ...event, date: toLocalDateTime(event.date) });
    setEditorOpen(true);
  }

  async function saveEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setBusy(true);
    setDataError('');
    setNotice('');
    try {
      const path = editingId ? `/api/portal/calendar/${encodeURIComponent(editingId)}` : '/api/portal/calendar';
      const response = await fetch(path, {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ event: { ...form, date: new Date(form.date).toISOString() } }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Could not save calendar event.');
      setEvents((current) => [payload.event as CalendarEvent, ...current.filter((item) => item.id !== payload.event.id)]
        .sort((a, b) => a.date.localeCompare(b.date)));
      setNotice(editingId ? 'Event updated and shared with the tablet app.' : 'Event created and shared with the tablet app.');
      setEditorOpen(false);
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'Could not save calendar event.');
    } finally {
      setBusy(false);
    }
  }

  async function deleteEvent(event: CalendarEvent) {
    if (!token || !window.confirm(`Delete “${event.title}” from the company calendar?`)) return;
    setBusy(true);
    setDataError('');
    try {
      const response = await fetch(`/api/portal/calendar/${encodeURIComponent(event.id)}`, {
        method: 'DELETE', headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Could not delete calendar event.');
      setEvents((current) => current.filter((item) => item.id !== event.id));
      setNotice('Event deleted from the shared calendar.');
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'Could not delete calendar event.');
    } finally {
      setBusy(false);
    }
  }

  function signOut() {
    sessionStorage.removeItem('portalStaffIdToken');
    setToken('');
    setEvents([]);
    setEditorOpen(false);
  }

  if (!authReady) return <div className="p-8 text-sm text-ui-textMuted">Checking calendar access…</div>;
  if (!token) return (
    <div className="mx-auto mt-10 max-w-md">
      <Card><CardBody className="space-y-5">
        <PageHeader title="Staff sign in" subtitle="Sign in with your portal staff account to manage company events." />
        {authError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{authError}</p>}
        <form className="space-y-4" onSubmit={signIn}>
          <label className="block text-sm">Email<input className="mt-1 h-11 w-full rounded-xl border px-3" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label className="block text-sm">Password<input className="mt-1 h-11 w-full rounded-xl border px-3" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          <Button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
        </form>
      </CardBody></Card>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Team Calendar" subtitle="Create and manage company events shared with the tablet app." actions={<Button onClick={openCreate}>Create event</Button>} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" className="text-sm text-ui-textMuted">{notice || (dataError ? <span className="text-red-700">{dataError}</span> : `${events.length} shared event${events.length === 1 ? '' : 's'}`)}</p>
        <Button variant="secondary" onClick={signOut}>Sign out</Button>
      </div>

      {editorOpen && <Card><CardBody>
        <form className="space-y-4" onSubmit={saveEvent}>
          <h2 className="text-lg font-semibold text-ui-textPrimary">{editingId ? 'Edit event' : 'Create event'}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block text-sm">Title<input className="mt-1 h-11 w-full rounded-xl border px-3" maxLength={180} required value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} /></label>
            <label className="block text-sm">Date and time<input className="mt-1 h-11 w-full rounded-xl border px-3" type="datetime-local" required value={form.date} onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))} /></label>
            <label className="block text-sm">Location<input className="mt-1 h-11 w-full rounded-xl border px-3" maxLength={160} value={form.location || ''} onChange={(event) => setForm((current) => ({ ...current, location: event.target.value }))} /></label>
            <label className="block text-sm">Category<select className="mt-1 h-11 w-full rounded-xl border bg-white px-3" value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value as EventForm['category'] }))}>{CATEGORIES.map((category) => <option key={category} value={category}>{category[0].toUpperCase() + category.slice(1)}</option>)}</select></label>
          </div>
          <label className="block text-sm">Description<textarea className="mt-1 w-full rounded-xl border px-3 py-2" rows={3} maxLength={2000} value={form.description || ''} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} /></label>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setEditorOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Saving…' : editingId ? 'Save changes' : 'Add event'}</Button>
          </div>
        </form>
      </CardBody></Card>}

      <Card><CardBody className="space-y-3">
        <h2 className="text-lg font-semibold text-ui-textPrimary">Company events</h2>
        {events.length === 0 ? <p className="py-8 text-center text-sm text-ui-textMuted">No calendar events yet. Create one to share it with the tablet app.</p> : (
          <div className="divide-y divide-ui-border">
            {events.map((event) => <article key={event.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
              <div className="min-w-[220px] flex-1">
                <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-ui-textPrimary">{event.title}</h3><span className="rounded-full bg-ui-softBg px-2.5 py-1 text-xs text-ui-textMuted">{event.category}</span></div>
                <p className="mt-1 text-sm text-ui-textMuted">{prettyDate(event.date)}{event.location ? ` · ${event.location}` : ''}</p>
                {event.description && <p className="mt-2 text-sm text-ui-textSecondary">{event.description}</p>}
              </div>
              <div className="flex gap-2"><Button variant="secondary" onClick={() => openEdit(event)}>Edit</Button><Button variant="ghost" onClick={() => deleteEvent(event)} disabled={busy}>Delete</Button></div>
            </article>)}
          </div>
        )}
      </CardBody></Card>
    </div>
  );
}
