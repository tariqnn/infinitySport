'use client';

import { type FormEvent, useEffect, useState } from 'react';
import { Button, Card, CardBody, Input, PageHeader } from '../_components/ui';

const FIREBASE_WEB_API_KEY = 'AIzaSyD9zXb_5drVmFPNPxqD14awK02DgspcWH8';
const EMPTY_SETTINGS = { timezone: 'Asia/Amman', bookingWindowDays: 30, notifyEmail: '' };

function firebaseAuthUrl(path: string) {
  const emulatorHost = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST;
  return `${emulatorHost ? `http://${emulatorHost}` : 'https://identitytoolkit.googleapis.com'}/v1/${path}?key=${FIREBASE_WEB_API_KEY}`;
}

export default function SettingsPage() {
  const [settings, setSettings] = useState(EMPTY_SETTINGS);
  const [token, setToken] = useState('');
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [dataError, setDataError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  async function loadSettings(idToken: string) {
    const response = await fetch('/api/portal/settings', {
      headers: { Authorization: `Bearer ${idToken}` }, cache: 'no-store',
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'Could not load settings.');
    setSettings({ ...EMPTY_SETTINGS, ...payload.settings });
  }

  useEffect(() => {
    const saved = sessionStorage.getItem('portalStaffIdToken') || '';
    if (saved) {
      setToken(saved);
      void loadSettings(saved).catch((error) => {
        setDataError(error instanceof Error ? error.message : 'Could not load settings.');
        if (error instanceof Error && error.message.toLowerCase().includes('session')) {
          sessionStorage.removeItem('portalStaffIdToken');
          setToken('');
        }
      });
    }
    setReady(true);
  }, []);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setAuthError('');
    try {
      const response = await fetch(firebaseAuthUrl('accounts:signInWithPassword'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password, returnSecureToken: true }),
      });
      const payload = await response.json();
      if (!response.ok || typeof payload.idToken !== 'string') throw new Error('Email or password is incorrect.');
      await loadSettings(payload.idToken);
      sessionStorage.setItem('portalStaffIdToken', payload.idToken);
      setToken(payload.idToken);
      setPassword('');
    } catch (error) {
      setAuthError(error instanceof Error && error.message.includes('access')
        ? error.message
        : 'Email or password is incorrect, or this account is not authorized for settings.');
    } finally {
      setBusy(false);
    }
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const days = Number(settings.bookingWindowDays);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      setDataError('Booking window must be from 1 to 365 days.');
      return;
    }
    setBusy(true);
    setDataError('');
    setNotice('');
    try {
      const response = await fetch('/api/portal/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ settings: { ...settings, bookingWindowDays: days } }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Could not save settings.');
      setSettings({ ...EMPTY_SETTINGS, ...payload.settings });
      setNotice('Settings saved and shared with the portal app.');
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'Could not save settings.');
    } finally {
      setBusy(false);
    }
  }

  function signOut() {
    sessionStorage.removeItem('portalStaffIdToken');
    setToken('');
  }

  if (!ready) return <div className="p-8 text-sm text-ui-textMuted">Checking settings access…</div>;
  if (!token) return (
    <div className="mx-auto mt-10 max-w-md">
      <Card><CardBody className="space-y-5">
        <PageHeader title="Staff sign in" subtitle="Sign in to access shared company settings." />
        {authError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{authError}</p>}
        <form className="space-y-4" onSubmit={signIn}>
          <label className="block text-sm">Email<Input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label className="block text-sm">Password<Input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          <Button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
        </form>
      </CardBody></Card>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" subtitle="Manage company preferences shared across the portal." />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" className="text-sm text-ui-textMuted">{notice || (dataError ? <span className="text-red-700">{dataError}</span> : 'Company settings sync with the tablet app.')}</p>
        <Button variant="secondary" onClick={signOut}>Sign out</Button>
      </div>
      <form className="space-y-5" onSubmit={saveSettings}>
        <Card><CardBody className="space-y-4">
          <h2 className="text-lg font-semibold text-ui-textPrimary">Organization</h2>
          <p className="text-sm text-ui-textMuted">The timezone controls how portal dates and scheduled activity are displayed.</p>
          <Input label="Timezone" required value={settings.timezone} onChange={(event) => setSettings((current) => ({ ...current, timezone: event.target.value }))} />
        </CardBody></Card>
        <Card><CardBody className="space-y-4">
          <h2 className="text-lg font-semibold text-ui-textPrimary">Booking Rules</h2>
          <p className="text-sm text-ui-textMuted">Choose how far ahead members can reserve facilities.</p>
          <Input label="Booking Window (Days)" type="number" min={1} max={365} required value={settings.bookingWindowDays} onChange={(event) => setSettings((current) => ({ ...current, bookingWindowDays: Number(event.target.value) }))} />
        </CardBody></Card>
        <Card><CardBody className="space-y-4">
          <h2 className="text-lg font-semibold text-ui-textPrimary">Notifications</h2>
          <p className="text-sm text-ui-textMuted">Email address for company activity and system alerts.</p>
          <Input label="Notification Email" type="email" value={settings.notifyEmail} onChange={(event) => setSettings((current) => ({ ...current, notifyEmail: event.target.value }))} />
        </CardBody></Card>
        <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Settings'}</Button>
      </form>
    </div>
  );
}
