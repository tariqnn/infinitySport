'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowPathIcon, ChatBubbleLeftRightIcon, GiftIcon, NoSymbolIcon } from '@heroicons/react/24/outline';
import { Badge, Button, Card, CardBody, PageHeader } from '../_components/ui';
import type { RenewalRow } from '../../lib/familyRequests';
import type { RedemptionRow } from '../../lib/pointRedemptions';

type Data = { today: string; renewals: RenewalRow[]; redemptions: RedemptionRow[]; absences: Array<{ id: string; name: string; day: string; reason: string }> };
const REASONS: Record<string, string> = { sick: 'Sick', travel: 'Travelling', school: 'School', other: 'No reason given' };
const FILTERS = [['all', 'Everyone'], ['yes', 'Wants to renew'], ['none', 'No answer'], ['no', 'Not this time'], ['ended', 'Finished']] as const;
const day = (value: string | Date) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Amman' }).format(new Date(value));
const whatsapp = (phone: string) => { const digits = phone.replace(/\D/g, '').replace(/^00/, ''); return digits.length < 8 ? null : `https://wa.me/${digits.startsWith('962') || (phone.trim().startsWith('+')) ? digits : `962${digits.replace(/^0/, '')}`}`; };
const fits = (row: RenewalRow, filter: string) => filter === 'all' || (filter === 'ended' ? row.left === 0 : filter === 'none' ? !row.answer : row.answer === filter);

export default function FamilyRequestsPage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<string>('all');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/portal/family-requests', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setData(result);
    } catch (cause) { setError(cause instanceof Error && cause.message ? cause.message : 'The requests could not be loaded. Refresh and try again.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function handle(row: RedemptionRow, status: 'DELIVERED' | 'CANCELLED') {
    if (status === 'CANCELLED' && !window.confirm(`Cancel "${row.itemName}" for ${row.playerName}? The ${row.points} points go back to the player.`)) return;
    setBusy(row.id); setError('');
    try {
      const response = await fetch('/api/portal/family-requests', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: row.id, status }) });
      if (!response.ok) setError((await response.json().catch(() => null))?.error ?? 'It could not be saved. Try again.');
      await load();
    } catch { setError('It could not be saved. Check your connection and try again.'); } finally { setBusy(''); }
  }

  const waiting = data?.redemptions.filter((row) => row.status === 'REQUESTED') ?? [];
  const handled = data?.redemptions.filter((row) => row.status !== 'REQUESTED') ?? [];
  const shown = data?.renewals.filter((row) => fits(row, filter)) ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title="Family Requests" subtitle="What families answered and asked for in the Infinity Sports app." actions={<Button variant="secondary" onClick={() => { setError(''); void load(); }} leadingIcon={<ArrowPathIcon className="h-4 w-4" />}>Refresh</Button>} />
      {error && <p role="alert" className="rounded-xl border border-ui-danger/30 bg-ui-danger/10 px-4 py-3 text-sm font-semibold text-ui-danger">{error}</p>}
      {!data && !error && <p className="text-ui-textMuted">Loading requests…</p>}
      {data && <>
        <Card><CardBody className="p-5">
          <h2 className="text-xl font-extrabold text-ui-textPrimary">Renewals</h2>
          <p className="mt-1 text-sm text-ui-textMuted">Players with 5 days or 2 sessions left, and those who finished in the last 30 days. The payment and the new month stay in Registrations.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {FILTERS.map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className={`h-11 rounded-xl border px-4 text-sm font-semibold ${filter === value ? 'border-brand-primaryBlue bg-brand-primaryBlue/10 text-brand-primaryBlue' : 'border-ui-border text-ui-textPrimary'}`}>{label} ({data.renewals.filter((row) => fits(row, value)).length})</button>)}
          </div>
          {!shown.length && <p className="mt-5 text-ui-textMuted">Nobody here right now.</p>}
          <ul className="mt-4 divide-y divide-ui-border">
            {shown.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <span className="min-w-[180px] flex-1"><span dir="auto" className="block font-bold text-ui-textPrimary">{row.name}</span><span className="block text-sm text-ui-textMuted">{row.packageName}</span></span>
                <span className="w-40 text-sm font-semibold text-ui-textPrimary">{row.left > 0 ? `${row.left} ${row.left === 1 ? row.unit.slice(0, -1) : row.unit} left` : row.endedDaysAgo ? `Finished ${row.endedDaysAgo} day${row.endedDaysAgo === 1 ? '' : 's'} ago` : 'Finished'}</span>
                <span className="w-48">{row.answer === 'yes' ? <Badge variant="success">Wants to renew</Badge> : row.answer === 'no' ? <Badge variant="danger">Not this time</Badge> : <Badge variant="warning">{row.hasApp ? 'No answer yet' : 'Not on the app'}</Badge>}{row.answeredAt && <span className="mt-1 block text-xs text-ui-textMuted">{day(row.answeredAt)}</span>}</span>
                {whatsapp(row.phone) ? <a href={whatsapp(row.phone)!} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${row.name}`} className="inline-flex h-11 items-center gap-2 rounded-xl border border-ui-border px-4 text-sm font-semibold text-ui-textPrimary"><ChatBubbleLeftRightIcon className="h-4 w-4" />WhatsApp</a> : <span className="text-sm text-ui-textMuted">No phone</span>}
              </li>
            ))}
          </ul>
        </CardBody></Card>

        <Card><CardBody className="p-5">
          <h2 className="text-xl font-extrabold text-ui-textPrimary">Rewards to hand over</h2>
          <p className="mt-1 text-sm text-ui-textMuted">Items families took with their points. The points are already gone from the player.</p>
          {!waiting.length && <p className="mt-5 text-ui-textMuted">Nothing to hand over.</p>}
          <ul className="mt-4 divide-y divide-ui-border">
            {waiting.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3">
                <GiftIcon className="h-6 w-6 text-brand-primaryBlue" />
                <span className="min-w-[180px] flex-1"><span className="block font-bold text-ui-textPrimary">{row.itemName}</span><span className="block text-sm text-ui-textMuted"><span dir="auto">{row.playerName}</span>, {row.points} points, {day(row.createdAt)}</span>{row.note && <span className="mt-1 block text-sm font-semibold text-ui-danger">{row.note}</span>}</span>
                <Button size="sm" isLoading={busy === row.id} disabled={Boolean(busy)} onClick={() => void handle(row, 'DELIVERED')}>Handed over</Button>
                <Button size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => void handle(row, 'CANCELLED')}>Cancel, give points back</Button>
              </li>
            ))}
          </ul>
          {handled.length > 0 && <details className="mt-4 border-t border-ui-border pt-4"><summary className="cursor-pointer font-semibold text-ui-textPrimary">Earlier ({handled.length})</summary><ul className="mt-2 divide-y divide-ui-border">{handled.map((row) => <li key={row.id} className="py-2 text-sm text-ui-textMuted"><b className="text-ui-textPrimary">{row.itemName}</b>, <span dir="auto">{row.playerName}</span>, {row.points} points: {row.status === 'DELIVERED' ? 'handed over' : 'cancelled'} {row.handledAt ? day(row.handledAt) : ''} by {row.handledBy}</li>)}</ul></details>}
        </CardBody></Card>

        <Card><CardBody className="p-5">
          <h2 className="text-xl font-extrabold text-ui-textPrimary">Can&apos;t come</h2>
          <p className="mt-1 text-sm text-ui-textMuted">Families who told the coach in advance. Coaches see this in the app too.</p>
          {!data.absences.length && <p className="mt-5 text-ui-textMuted">Nobody so far.</p>}
          <ul className="mt-4 divide-y divide-ui-border">{data.absences.map((row) => <li key={row.id} className="flex items-center gap-3 py-3"><NoSymbolIcon className="h-5 w-5 text-ui-textMuted" /><span dir="auto" className="flex-1 font-bold text-ui-textPrimary">{row.name}</span><span className="text-sm text-ui-textMuted">{row.day === data.today ? 'Today' : day(`${row.day}T12:00:00Z`)}, {REASONS[row.reason] ?? REASONS.other}</span></li>)}</ul>
        </CardBody></Card>
      </>}
    </div>
  );
}
