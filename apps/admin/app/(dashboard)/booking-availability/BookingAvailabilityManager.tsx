'use client';

import { startTransition, useState, useEffect, useActionState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { useActionToast } from '../../_components/useActionToast';
import { EditorPanel, Empty, Field, LoadFailed, Loading, PanelForm, Toolbar, useConfirm, useOpenNew } from '../../_components/ui';
import {
  listBlockedSlotsAction,
  updateBlockedSlotAction,
  createClubBookingAction,
  updateClubBookingAction,
  createSingleSlotAction,
  deleteBlockedSlotAction,
  deleteClubBookingByLabelAction,
} from './actions';

interface BlockedSlot {
  id: string;
  dayOfWeek: string;
  courtType: string;
  time: string;
  isBlocked: boolean;
  label: string | null;
  startDate: string | null;
  endDate: string | null;
}

const COURT_TYPES = ['Basketball AC', 'Basketball 3x3', 'Padel', 'Volleyball'] as const;
const DAYS_OF_WEEK = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const;
const TIME_OPTIONS = (() => {
  const out: string[] = [];
  for (let h = 0; h <= 23; h++) out.push(`${String(h).padStart(2, '0')}:00`);
  out.push('00:00');
  return [...new Set(out)].sort((a, b) => {
    if (a === '00:00') return 1;
    if (b === '00:00') return -1;
    return a.localeCompare(b);
  });
})();

const initialState = { status: 'idle' as const };

type EditClub = { label: string; courtType: string; time: string; daysOfWeek: string[]; startDate: string; endDate: string } | null;

export function BookingAvailabilityManager() {
  const [slots, setSlots] = useState<BlockedSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const confirm = useConfirm();
  useOpenNew(() => setShowAddClub(true), !loading);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showAddClub, setShowAddClub] = useState(false);
  const [showAddSlot, setShowAddSlot] = useState(false);
  const [editingClub, setEditingClub] = useState<EditClub>(null);

  const [state, action] = useActionState(updateBlockedSlotAction, initialState);
  const [createClubState, createClubAction, createClubPending] = useActionState(createClubBookingAction, initialState);
  const [updateClubState, updateClubAction, updateClubPending] = useActionState(updateClubBookingAction, initialState);
  const [createSlotState, createSlotAction, createSlotPending] = useActionState(createSingleSlotAction, initialState);
  const [deleteSlotState, deleteSlotAction] = useActionState(deleteBlockedSlotAction, initialState);
  const [deleteClubState, deleteClubAction] = useActionState(deleteClubBookingByLabelAction, initialState);

  useActionToast(state);
  useActionToast(createClubState);
  useActionToast(updateClubState);
  useActionToast(createSlotState);
  useActionToast(deleteSlotState);
  useActionToast(deleteClubState);

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (state.status === 'success') load();
  }, [state]);
  useEffect(() => {
    if (createClubState.status === 'success') {
      load();
      setShowAddClub(false);
      setEditingClub(null);
    }
  }, [createClubState]);
  useEffect(() => {
    if (updateClubState.status === 'success') {
      load();
      setShowAddClub(false);
      setEditingClub(null);
    }
  }, [updateClubState]);
  useEffect(() => {
    if (createSlotState.status === 'success') {
      load();
      setShowAddSlot(false);
    }
  }, [createSlotState]);
  useEffect(() => {
    if (deleteSlotState.status === 'success' || deleteClubState.status === 'success') {
      load();
      setEditingClub(null);
    }
  }, [deleteSlotState, deleteClubState]);

  async function load() {
    try {
      setLoadError(null);
      const data = await listBlockedSlotsAction();
      const list = Array.isArray(data) ? data : [];
      setSlots(
        list.map((s: Record<string, unknown>) => ({
          id: String(s.id ?? ''),
          dayOfWeek: String(s.dayOfWeek ?? ''),
          courtType: String(s.courtType ?? ''),
          time: String(s.time ?? ''),
          isBlocked: Boolean(s.isBlocked !== false),
          label: s.label != null ? String(s.label) : null,
          startDate: s.startDate != null ? String(s.startDate) : null,
          endDate: s.endDate != null ? String(s.endDate) : null,
        })),
      );
    } catch {
      setSlots([]);
      setLoadError('Could not load blocked slots from the database.');
    } finally {
      setLoading(false);
    }
  }

  const formatTime = (t: string) => {
    if (!t) return t;
    const [h, m] = t.split(':');
    const hh = parseInt(h ?? '0', 10);
    const isPm = hh >= 12;
    const h12 = hh % 12 === 0 ? 12 : hh % 12;
    return `${h12}:00 ${isPm ? 'PM' : 'AM'}`;
  };

  const formatDateRange = (start: string | null, end: string | null) => {
    if (!start && !end) return 'Every week';
    const s = start ? new Date(start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '…';
    const e = end ? new Date(end).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '…';
    if (start && end && start.slice(0, 10) === end.slice(0, 10)) return s;
    return `${s} – ${e}`;
  };

  // Group slots by label (empty string for no label)
  const grouped = slots.reduce<Record<string, BlockedSlot[]>>((acc, slot) => {
    const key = slot.label ?? '';
    if (!acc[key]) acc[key] = [];
    acc[key].push(slot);
    return acc;
  }, {});

  if (loading) return <Loading />;
  if (loadError && slots.length === 0) return <LoadFailed onRetry={load} />;

  const clubFormDefault = editingClub
    ? {
        label: editingClub.label,
        courtType: editingClub.courtType,
        time: editingClub.time,
        daysOfWeek: editingClub.daysOfWeek,
        startDate: editingClub.startDate || '',
        endDate: editingClub.endDate || '',
      }
    : { label: '', courtType: COURT_TYPES[0], time: TIME_OPTIONS[0], daysOfWeek: [] as string[], startDate: '', endDate: '' };

  const send = (action: (data: FormData) => void) => (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const data = new FormData(event.currentTarget); startTransition(() => action(data)); };
  const post = (action: (data: FormData) => void, values: Record<string, string>) => { const data = new FormData(); Object.entries(values).forEach(([key, value]) => data.set(key, value)); startTransition(() => action(data)); };
  const dayName = (value: string) => value.charAt(0) + value.slice(1).toLowerCase();
  const courts = COURT_TYPES.map((court) => <option key={court} value={court}>{court}</option>);
  const times = TIME_OPTIONS.map((time) => <option key={time} value={time}>{formatTime(time)}</option>);
  const closeClub = () => { setShowAddClub(false); setEditingClub(null); };
  const clubState = editingClub ? updateClubState : createClubState;

  return (
    <>
      <Toolbar count={slots.filter((slot) => slot.isBlocked).length} noun="blocked hours" addLabel="Block a weekly time" onAdd={() => setShowAddClub(true)}>
        <button type="button" onClick={() => setShowAddSlot(true)} className="btn-secondary max-sm:order-last max-sm:w-full">Block one date</button>
      </Toolbar>
      {!slots.length ? <Empty title="Nothing is blocked" text="Every hour is open for public booking. Block the times your clubs and teams use." action="Block a weekly time" onAction={() => setShowAddClub(true)} /> : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {Object.entries(grouped).map(([label, group]) => {
            const first = group[0]; const name = label || 'Single dates';
            // The edit form holds one court and one time, so a club with several is changed hour by hour.
            const simple = Boolean(label) && group.every((slot) => slot.courtType === first.courtType && slot.time === first.time);
            return (
              <section key={label || 'none'} className="glass-card">
                <header className="flex items-start justify-between gap-3 p-5 pb-3"><div className="min-w-0"><h2 dir="auto" className="font-bold">{name}</h2>{simple && <p className="text-sm text-[var(--text-muted)]">{first.courtType}, {formatTime(first.time)}</p>}</div>
                  {label && <div className="-mr-2 -mt-1.5 flex shrink-0 gap-1">{simple && <button type="button" aria-label={`Edit ${name}`} className="btn-quiet" onClick={() => setEditingClub({ label, courtType: first.courtType, time: first.time, daysOfWeek: group.map((slot) => slot.dayOfWeek), startDate: first.startDate?.slice(0, 10) ?? '', endDate: first.endDate?.slice(0, 10) ?? '' })}>Edit</button>}<button type="button" aria-label={`Delete ${name}`} title="Delete" className="icon-btn hover:!bg-red-50 hover:!text-red-600" onClick={async () => { if (await confirm({ title: `Delete “${name}”?`, text: `All ${group.length} blocked hours open for public booking.` })) post(deleteClubAction, { label }); }}><Trash2 className="h-4 w-4" /></button></div>}
                </header>
                <ul className="divide-y divide-[var(--border-muted)] border-t border-[var(--border-muted)]">
                  {group.map((slot) => (
                    <li key={slot.id} className="flex items-center gap-3 px-5 py-2.5">
                      <div className="min-w-0 flex-1 text-sm"><p className="font-semibold">{dayName(slot.dayOfWeek)}{!simple && `, ${formatTime(slot.time)}`}</p><p className="text-[var(--text-muted)]">{[!simple && slot.courtType, formatDateRange(slot.startDate, slot.endDate)].filter(Boolean).join(' · ')}</p></div>
                      <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm">{slot.isBlocked ? 'Blocked' : 'Open'}<input type="checkbox" role="switch" aria-label={`Block ${name} on ${dayName(slot.dayOfWeek)}`} checked={slot.isBlocked} onChange={() => { setSlots((rows) => rows.map((row) => row.id === slot.id ? { ...row, isBlocked: !slot.isBlocked } : row)); post(action, { id: slot.id, isBlocked: slot.isBlocked ? 'false' : 'true' }); }} className="switch" /></label>
                      <button type="button" aria-label={`Delete ${dayName(slot.dayOfWeek)} from ${name}`} title="Delete" className="icon-btn hover:!bg-red-50 hover:!text-red-600" onClick={async () => { if (await confirm({ title: `Delete ${dayName(slot.dayOfWeek)}, ${formatTime(slot.time)}?`, text: 'This hour opens for public booking.' })) post(deleteSlotAction, { id: slot.id }); }}><Trash2 className="h-4 w-4" /></button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {(showAddClub || editingClub) && (
        <EditorPanel title={editingClub ? editingClub.label : 'Block a weekly time'} hint="For clubs, teams and training that repeat." onClose={closeClub}>
          <PanelForm onSubmit={send(editingClub ? updateClubAction : createClubAction)} label={editingClub ? 'Save changes' : 'Block this time'} pending={createClubPending || updateClubPending} error={clubState.status === 'error' ? clubState.message : undefined}>
            {editingClub && <input type="hidden" name="editPreviousLabel" value={editingClub.label} />}
            <Field label="Club or team"><input name="label" dir="auto" required defaultValue={clubFormDefault.label} placeholder="Warriors training" className="surface-input" /></Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Court"><select name="courtType" defaultValue={clubFormDefault.courtType} className="surface-input">{courts}</select></Field>
              <Field label="Hour"><select name="time" defaultValue={clubFormDefault.time} className="surface-input">{times}</select></Field>
            </div>
            <fieldset><legend className="text-sm font-semibold">Days</legend><div className="mt-1.5 flex flex-wrap gap-2">{DAYS_OF_WEEK.map((day) => <label key={day} className="day"><input type="checkbox" name="daysOfWeek" value={day} defaultChecked={clubFormDefault.daysOfWeek.includes(day)} className="sr-only" />{dayName(day)}</label>)}</div></fieldset>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="From (optional)"><input type="date" name="startDate" defaultValue={clubFormDefault.startDate} className="surface-input" /></Field>
              <Field label="Until (optional)"><input type="date" name="endDate" defaultValue={clubFormDefault.endDate} className="surface-input" /></Field>
            </div>
          </PanelForm>
        </EditorPanel>
      )}
      {showAddSlot && (
        <EditorPanel title="Block one date" hint="For a single hour on a single day." onClose={() => setShowAddSlot(false)}>
          <PanelForm onSubmit={send(createSlotAction)} label="Block this hour" pending={createSlotPending} error={createSlotState.status === 'error' ? createSlotState.message : undefined}>
            <Field label="Date"><input type="date" name="slotDate" required min={new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10)} className="surface-input" /></Field>
            <div className="grid gap-5 sm:grid-cols-2"><Field label="Court"><select name="courtType" className="surface-input">{courts}</select></Field><Field label="Hour"><select name="time" className="surface-input">{times}</select></Field></div>
          </PanelForm>
        </EditorPanel>
      )}
    </>
  );
}
