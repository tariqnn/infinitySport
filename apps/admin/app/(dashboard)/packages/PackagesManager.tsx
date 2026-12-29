'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { apiClient } from '../../../lib/apiClient';
import { Chip, EditorPanel, Empty, Field, LoadFailed, Loading, PanelForm, RowButtons, Switch, Toolbar } from '../../_components/ui';
import { useCollection } from '../../_components/useCollection';

export type PackageRow = {
  id: string; sportType: string; name: string; description: string | null; descriptionBullets: string[] | null; sessionsCount: number; trackingType: string; pricingType: string;
  currentPriceJod: number | null; timeSlots: unknown; isActive: boolean; showOnWebsite?: boolean; sortOrder: number; createdAt: string; updatedAt: string;
};

const slotsOf = (row?: PackageRow) => Array.isArray(row?.timeSlots) ? (row.timeSlots as ({ label?: string } | string)[]).map((slot) => typeof slot === 'string' ? slot : slot?.label ?? '').filter(Boolean) : [];
const lines = (value: string) => value.split('\n').map((line) => line.trim()).filter(Boolean);

export function PackagesManager() {
  const programs = useCollection<PackageRow>({
    noun: 'Program', nameOf: (row) => row.name,
    load: async () => { const rows = await apiClient.getPackages(); return Array.isArray(rows) ? rows : []; },
    create: (payload) => apiClient.createPackage(payload), update: (id, payload) => apiClient.updatePackage(id, payload), remove: (id) => apiClient.deletePackage(id),
  });
  const [search, setSearch] = useState('');
  const shown = useMemo(() => programs.items.filter((row) => `${row.name} ${row.sportType}`.toLowerCase().includes(search.trim().toLowerCase())), [programs.items, search]);

  async function move(index: number, step: -1 | 1) {
    const next = [...programs.items]; [next[index], next[index + step]] = [next[index + step], next[index]];
    programs.setPending(true);
    try {
      // Number the whole list, because programs that share a number would not move.
      for (const [place, row] of next.entries()) if (row.sortOrder !== place) await apiClient.updatePackage(row.id, { sortOrder: place });
    } catch (cause) { console.error('Failed to reorder:', cause); programs.push({ type: 'error', message: 'The order was not fully saved. Please try again.' }); } finally { await programs.reload(); programs.setPending(false); }
  }

  if (programs.status === 'loading') return <Loading />;
  if (programs.status === 'failed') return <LoadFailed onRetry={programs.reload} />;
  return (
    <>
      <Toolbar count={shown.length} noun="programs" search={search} onSearch={setSearch} addLabel="Add a program" onAdd={() => programs.open('new')} />
      {shown.length ? (
        <ul className="glass-card divide-y divide-[var(--border-muted)]">
          {shown.map((row, index) => (
            <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4 max-sm:gap-x-2 sm:px-5">
              {!search && <div className="flex shrink-0 flex-col max-sm:order-last max-sm:ml-auto max-sm:flex-row"><button type="button" aria-label={`Move ${row.name} up`} onClick={() => move(index, -1)} disabled={index === 0 || programs.pending} className="icon-btn !h-7 !w-9 max-sm:!h-10"><ArrowUp className="h-4 w-4" /></button><button type="button" aria-label={`Move ${row.name} down`} onClick={() => move(index, 1)} disabled={index === shown.length - 1 || programs.pending} className="icon-btn !h-7 !w-9 max-sm:!h-10"><ArrowDown className="h-4 w-4" /></button></div>}
              <div className="min-w-0 flex-1 basis-64"><h3 dir="auto" className="font-bold">{row.name}</h3><p dir="auto" className="text-sm text-[var(--text-muted)]">{[row.sportType, ...slotsOf(row)].join(' · ')}</p></div>
              <p className="shrink-0 text-right font-semibold tabular-nums sm:w-28">{row.pricingType === 'MANUAL' ? 'Ask for price' : `${row.currentPriceJod ?? 0} JOD`}</p>
              <div className="shrink-0 sm:w-28">{row.showOnWebsite === false ? <Chip>Hidden</Chip> : row.isActive ? <Chip tone="green">On website</Chip> : <Chip tone="amber">Closed</Chip>}</div>
              <RowButtons name={row.name} onEdit={() => programs.open(row)} onDelete={() => programs.destroy(row)} disabled={programs.pending} />
            </li>
          ))}
        </ul>
      ) : search ? <Empty title="No program matches your search" /> : <Empty title="No programs yet" text="Programs appear on the website and in the registration form." action="Add a program" onAction={() => programs.open('new')} />}
      {programs.editing && <EditorPanel title={programs.current ? programs.current.name : 'Add a program'} hint="Shown on the website and in the registration form." onClose={programs.close}><ProgramForm key={programs.current?.id ?? 'new'} row={programs.current} nextOrder={programs.items.length} pending={programs.pending} error={programs.error} onSave={programs.save} /></EditorPanel>}
    </>
  );
}

function ProgramForm({ row, nextOrder, pending, error, onSave }: { row?: PackageRow; nextOrder: number; pending: boolean; error: string; onSave: (payload: unknown) => void }) {
  const [fixed, setFixed] = useState(row?.pricingType !== 'MANUAL');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget); const text = (name: string) => data.get(name)?.toString().trim() || '';
    const bullets = lines(text('descriptionBullets')); const slots = lines(text('timeSlots'));
    onSave({
      sportType: text('sportType') || 'Other', name: text('name'), description: text('description') || null,
      descriptionBullets: bullets.length ? bullets : null, timeSlots: slots.length ? slots.map((label) => ({ label })) : null,
      sessionsCount: parseInt(text('sessionsCount'), 10) || 0, trackingType: text('trackingType') || 'SESSIONS',
      pricingType: fixed ? 'FIXED' : 'MANUAL', currentPriceJod: fixed ? parseInt(text('currentPriceJod'), 10) || 0 : null,
      isActive: data.get('isActive') === 'on', showOnWebsite: data.get('showOnWebsite') === 'on', sortOrder: row?.sortOrder ?? nextOrder,
    });
  }
  return (
    <PanelForm onSubmit={submit} label="Save program" pending={pending} error={error}>
      <Field label="Program name"><input name="name" dir="auto" defaultValue={row?.name} placeholder="Basketball Academy (age 8–11)" className="surface-input" required /></Field>
      <Field label="Sport"><input name="sportType" dir="auto" defaultValue={row?.sportType} placeholder="Basketball" className="surface-input" /></Field>
      <fieldset><legend className="text-sm font-semibold">Price</legend>
        <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-card-strong)] p-1">{([[true, 'Fixed price'], [false, 'Ask for price']] as const).map(([value, label]) => <button key={label} type="button" aria-pressed={fixed === value} onClick={() => setFixed(value)} className={`min-h-10 rounded-lg text-sm font-semibold ${fixed === value ? 'bg-white shadow-sm' : 'text-[var(--text-muted)]'}`}>{label}</button>)}</div>
        {fixed && <Field label="Amount (JOD)" className="mt-4"><input name="currentPriceJod" type="number" min={0} step={1} inputMode="numeric" defaultValue={row?.currentPriceJod ?? ''} placeholder="120" className="surface-input" required /></Field>}
      </fieldset>
      <Field label="Schedule" hint="One time on each line."><textarea name="timeSlots" dir="auto" defaultValue={slotsOf(row).join('\n')} rows={3} placeholder={'Monday, Wednesday 7–8 PM\nFriday 11 AM–12 PM'} className="surface-input" /></Field>
      <Field label="Short description"><textarea name="description" dir="auto" defaultValue={row?.description ?? ''} rows={3} className="surface-input" /></Field>
      <Field label="Key details" hint="One on each line, such as age group or sibling discount."><textarea name="descriptionBullets" dir="auto" defaultValue={row?.descriptionBullets?.join('\n') ?? ''} rows={4} className="surface-input" /></Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Number of sessions" hint="0 if it is not counted by session."><input name="sessionsCount" type="number" min={0} defaultValue={row?.sessionsCount ?? 0} className="surface-input" /></Field>
        <Field label="Attendance counted by" hint="Used in the staff portal."><select name="trackingType" defaultValue={row?.trackingType ?? 'SESSIONS'} className="surface-input"><option value="SESSIONS">Sessions</option><option value="DAYS">Days</option><option value="BOTH">Sessions and days</option></select></Field>
      </div>
      <Switch name="showOnWebsite" label="Show on the website" on={row?.showOnWebsite !== false} />
      <Switch name="isActive" label="Open for registration" hint="Turn off when the program is full or finished." on={row?.isActive !== false} />
    </PanelForm>
  );
}
