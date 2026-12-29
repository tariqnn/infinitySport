'use client';

import { startTransition, useState, useEffect, useActionState, useCallback, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight, MoreHorizontal, Phone, RefreshCw } from 'lucide-react';
import { bookingDocument, formatDocumentWhen, openDocument } from '../../../../../lib/printDocument';
import { createPortal } from 'react-dom';
import { useActionToast } from '../../_components/useActionToast';
import { Chip, EditorPanel, Empty, Field, LoadFailed, PanelForm, Switch, useConfirm } from '../../_components/ui';
import {
  deleteBookingAction,
  listBookingsAction,
  updateBookingPaymentAction,
  updateBookingAction,
  updateBookingStatusAction,
} from './actions';

interface Booking {
  id: string;
  facilityArea: string | null;
  startTime: string;
  endTime: string;
  status: 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
  isPaid: boolean;
  customerName: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
  member: { firstName: string; lastName: string } | null;
  notes: string | null;
  createdAt: string;
  hourlyRate?: number;
  totalAmount?: number;
  subtotalAmount?: number;
  discountType?: string;
  discountValue?: number | null;
  discountAmount?: number;
  discountReason?: string | null;
  totalHours?: number;
}

const initialState = { status: 'idle' as const };
type EditForm = {
  bookingId: string;
  status: Booking['status'];
  isPaid: boolean;
  notes: string;
  facilityArea: string;
  startTime: string;
  endTime: string;
  discountType: string;
  discountValue: string;
  discountReason: string;
};

type ActionMenuPosition = {
  top: number;
  left: number;
  openUp: boolean;
  maxHeight: number;
};

function todayISO() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

type RangePreset = 'day' | '3d' | '4d' | '5d' | '6d' | '7d' | 'week' | 'month' | 'year' | 'custom';

function getRangeBounds(
  preset: RangePreset,
  selectedDate: string,
  customStart: string,
  customEnd: string
): { start: string; end: string } {
  const pad = (n: number) => String(n).padStart(2, '0');
  if (preset === 'custom') {
    const start = customStart || todayISO();
    const end = customEnd || todayISO();
    const [s, e] = start <= end ? [start, end] : [end, start];
    return {
      start: `${s}T00:00:00.000+03:00`,
      end: `${e}T23:59:59.999+03:00`,
    };
  }
  const [y, m, d] = selectedDate.split('-').map(Number);
  const month0 = (m ?? 1) - 1;
  if (preset === 'day') {
    return {
      start: `${selectedDate}T00:00:00.000+03:00`,
      end: `${selectedDate}T23:59:59.999+03:00`,
    };
  }
  // Last N days ending on selected date
  if (preset === '3d' || preset === '4d' || preset === '5d' || preset === '6d' || preset === '7d') {
    const n = parseInt(preset, 10) as 3 | 4 | 5 | 6 | 7;
    const end = new Date(Date.UTC(y, month0, d));
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - (n - 1));
    const startStr = `${start.getUTCFullYear()}-${pad(start.getUTCMonth() + 1)}-${pad(start.getUTCDate())}`;
    return {
      start: `${startStr}T00:00:00.000+03:00`,
      end: `${selectedDate}T23:59:59.999+03:00`,
    };
  }
  if (preset === 'week') {
    const start = new Date(Date.UTC(y, month0, d));
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 6);
    const endStr = `${end.getUTCFullYear()}-${pad(end.getUTCMonth() + 1)}-${pad(end.getUTCDate())}`;
    return {
      start: `${selectedDate}T00:00:00.000+03:00`,
      end: `${endStr}T23:59:59.999+03:00`,
    };
  }
  if (preset === 'month') {
    const lastDay = new Date(Date.UTC(y, month0 + 1, 0)).getUTCDate();
    return {
      start: `${y}-${pad(m)}-01T00:00:00.000+03:00`,
      end: `${y}-${pad(m)}-${pad(lastDay)}T23:59:59.999+03:00`,
    };
  }
  if (preset === 'year') {
    return {
      start: `${y}-01-01T00:00:00.000+03:00`,
      end: `${y}-12-31T23:59:59.999+03:00`,
    };
  }
  return { start: `${selectedDate}T00:00:00.000+03:00`, end: `${selectedDate}T23:59:59.999+03:00` };
}

function bookingHours(booking: Booking): number {
  if (booking.status === 'CANCELLED') return 0;
  const start = new Date(booking.startTime).getTime();
  const end = new Date(booking.endTime).getTime();
  return (end - start) / (60 * 60 * 1000);
}

function toDateTimeInputValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}T${h}:${min}`;
}

const nameOf = (booking: Booking) => booking.customerName || (booking.member ? `${booking.member.firstName} ${booking.member.lastName}` : 'No name');
const STATUS = {
  PENDING: { label: 'Pending', tone: 'amber' }, CONFIRMED: { label: 'Confirmed', tone: 'green' }, COMPLETED: { label: 'Completed', tone: 'blue' }, CANCELLED: { label: 'Cancelled', tone: 'gray' },
} as const;

function bookingDisplayName(booking: Booking): string {
  return (
    booking.customerName ||
    (booking.member ? `${booking.member.firstName} ${booking.member.lastName}` : 'Another booking')
  );
}

export function BookingsManager() {
  const params = useSearchParams();
  // From the home page: everything still waiting, up to a year ahead.
  const waiting = params.get('waiting') === '1';
  const [rangePreset, setRangePreset] = useState<RangePreset>(waiting ? 'custom' : 'day');
  const [status, setStatus] = useState<'ALL' | Booking['status']>(waiting ? 'PENDING' : 'ALL');
  const linkedDate = params.get('date');
  const [selectedDate, setSelectedDate] = useState(() => linkedDate && /^\d{4}-\d{2}-\d{2}$/.test(linkedDate) ? linkedDate : todayISO());
  const confirm = useConfirm();
  const [customStartDate, setCustomStartDate] = useState(todayISO);
  const [customEndDate, setCustomEndDate] = useState(() => waiting ? `${Number(todayISO().slice(0, 4)) + 1}${todayISO().slice(4)}` : todayISO());
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<EditForm | null>(null);
  const [printingId, setPrintingId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState<ActionMenuPosition | null>(null);
  const [statusState, statusAction] = useActionState(updateBookingStatusAction, initialState);
  const [paymentState, paymentAction] = useActionState(updateBookingPaymentAction, initialState);
  const [editState, editAction, editPending] = useActionState(updateBookingAction, initialState);
  const [deleteState, deleteAction] = useActionState(deleteBookingAction, initialState);

  useActionToast(statusState);
  useActionToast(paymentState);
  useActionToast(editState);
  useActionToast(deleteState);

  const loadBookings = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const { start, end } = getRangeBounds(rangePreset, selectedDate, customStartDate, customEndDate);
      const data = await listBookingsAction({ startDate: start, endDate: end });
      setBookings(Array.isArray(data) ? data : []);
    } catch {
      setBookings([]);
      setLoadError('Could not load bookings from the database.');
    } finally {
      setLoading(false);
      setReady(true);
    }
  }, [rangePreset, selectedDate, customStartDate, customEndDate]);

  const closeActionMenu = useCallback(() => {
    setOpenMenuId(null);
    setMenuPosition(null);
  }, []);

  const openActionMenu = useCallback(
    (bookingId: string, trigger: HTMLButtonElement) => {
      if (openMenuId === bookingId) {
        closeActionMenu();
        return;
      }
      const rect = trigger.getBoundingClientRect();
      const menuWidth = 224;
      const estimatedMenuHeight = 360;
      const viewportPadding = 10;
      const gap = 8;
      const left = Math.min(
        Math.max(viewportPadding, rect.right - menuWidth),
        Math.max(viewportPadding, window.innerWidth - menuWidth - viewportPadding),
      );
      const spaceBelow = window.innerHeight - rect.bottom - viewportPadding;
      const spaceAbove = rect.top - viewportPadding;
      const openUp = spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow;
      const top = openUp ? rect.top - gap : rect.bottom + gap;
      const available = openUp ? spaceAbove : spaceBelow;
      const maxHeight = Math.max(220, Math.floor(available));

      setMenuPosition({ top, left, openUp, maxHeight });
      setOpenMenuId(bookingId);
    },
    [closeActionMenu, openMenuId],
  );

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  useEffect(() => {
    if (statusState.status === 'success') {
      loadBookings();
    }
  }, [statusState, loadBookings]);

  useEffect(() => {
    if (paymentState.status === 'success') {
      loadBookings();
    }
  }, [paymentState, loadBookings]);

  useEffect(() => {
    if (editState.status === 'success') {
      loadBookings();
      setEditing(null);
    }
  }, [editState, loadBookings]);

  useEffect(() => {
    if (deleteState.status === 'success') {
      loadBookings();
    }
  }, [deleteState, loadBookings]);

  useEffect(() => {
    if (!openMenuId) return;
    const handleViewportChange = () => closeActionMenu();
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [openMenuId, closeActionMenu]);

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const formatTime = (dateStr: string) => {
    return new Date(dateStr).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  const formatCurrency = (amount: number) => {
    return `${Math.round(amount)} JOD`;
  };

  const presetButtons: { value: RangePreset; label: string }[] = [
    { value: 'day', label: 'Day' },
    { value: '3d', label: 'Last 3 days' },
    { value: '4d', label: 'Last 4 days' },
    { value: '5d', label: 'Last 5 days' },
    { value: '6d', label: 'Last 6 days' },
    { value: '7d', label: 'Last 7 days' },
    { value: 'week', label: '7 days from date' },
    { value: 'month', label: 'Month' },
    { value: 'year', label: 'Year' },
    { value: 'custom', label: 'Choose dates' },
  ];

  const bookingsForSummary = bookings.filter((b) => b.status !== 'CANCELLED');
  const totalHours = bookingsForSummary.reduce((sum, b) => sum + bookingHours(b), 0);
  const paidBookingsCount = bookingsForSummary.filter((b) => b.isPaid).length;
  const unpaidBookingsCount = bookingsForSummary.length - paidBookingsCount;

  const editAvailability = (() => {
    if (!editing) return null;
    const start = new Date(editing.startTime);
    const end = new Date(editing.endTime);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return { ok: false, tone: 'danger' as const, message: 'Enter a valid start and end time.', conflicts: [] as Booking[] };
    }
    if (end.getTime() <= start.getTime()) {
      return { ok: false, tone: 'danger' as const, message: 'End time must be later than start time.', conflicts: [] as Booking[] };
    }
    const court = editing.facilityArea.trim();
    if (!court) {
      return {
        ok: true,
        tone: 'warning' as const,
        message: 'Set court/facility to run live overlap check.',
        conflicts: [] as Booking[],
      };
    }
    const overlapping = bookings.filter((b) => {
      if (b.id === editing.bookingId) return false;
      if (b.status === 'CANCELLED') return false;
      if ((b.facilityArea || '').trim() !== court) return false;
      const bStart = new Date(b.startTime).getTime();
      const bEnd = new Date(b.endTime).getTime();
      return bStart < end.getTime() && bEnd > start.getTime();
    }).sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
    if (overlapping.length > 0) {
      return {
        ok: false,
        tone: 'danger' as const,
        message: `Not free: ${overlapping.length} overlapping booking${overlapping.length > 1 ? 's' : ''} found.`,
        conflicts: overlapping,
      };
    }
    return {
      ok: true,
      tone: 'success' as const,
      message: 'Free slot: no overlap in currently loaded bookings.',
      conflicts: [] as Booking[],
    };
  })();

  const availabilityToneClass =
    editAvailability?.tone === 'danger'
      ? 'border-rose-300 bg-rose-50 text-rose-700'
      : editAvailability?.tone === 'success'
        ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
        : 'border-amber-300 bg-amber-50 text-amber-700';

  function printBookingReceipt(booking: Booking) {
    setPrintingId(booking.id);
    const customerName =
      booking.customerName ||
      (booking.member ? `${booking.member.firstName} ${booking.member.lastName}` : 'Guest');
    const ratePerHour = Number(booking.hourlyRate || 30);
    const totalHoursForReceipt = Number(booking.totalHours || 0);
    const totalAmountForReceipt = Number.isFinite(booking.totalAmount)
      ? Number(booking.totalAmount)
      : Math.max(0, Math.round(totalHoursForReceipt * ratePerHour));
    const subtotalForReceipt = Number.isFinite(booking.subtotalAmount)
      ? Number(booking.subtotalAmount)
      : totalAmountForReceipt + Number(booking.discountAmount || 0);
    const discountForReceipt = Math.max(0, subtotalForReceipt - totalAmountForReceipt);
    const paidToDate = booking.isPaid ? totalAmountForReceipt : 0;

    openDocument(
      bookingDocument({
        number: `BKR-${booking.id.slice(-8).toUpperCase()}`,
        issuedAt: booking.createdAt,
        customer: customerName,
        contact: booking.customerPhone || booking.customerEmail,
        court: booking.facilityArea,
        when: formatDocumentWhen(booking.startTime, booking.endTime),
        hours: totalHoursForReceipt,
        rate: ratePerHour,
        money: {
          subtotal: subtotalForReceipt,
          discount: discountForReceipt,
          discountReason: booking.discountReason,
          total: totalAmountForReceipt,
          paid: paidToDate,
          remaining: Math.max(0, totalAmountForReceipt - paidToDate),
        },
      }),
      true,
    );
    setPrintingId(null);
  }

  function openEditModal(booking: Booking) {
    setEditing({
      bookingId: booking.id,
      status: booking.status,
      isPaid: booking.isPaid,
      notes: booking.notes ?? '',
      facilityArea: booking.facilityArea ?? '',
      startTime: toDateTimeInputValue(booking.startTime),
      endTime: toDateTimeInputValue(booking.endTime),
      discountType: booking.discountType || 'NONE',
      discountValue: booking.discountValue == null ? '' : String(booking.discountValue),
      discountReason: booking.discountReason || '',
    });
  }

  function quickChangeStatus(booking: Booking, status: Booking['status']) {
    setBookings((prev) => prev.map((b) => (b.id === booking.id ? { ...b, status } : b)));
    const fd = new FormData();
    fd.set('bookingId', booking.id);
    fd.set('status', status);
    startTransition(() => statusAction(fd));
    closeActionMenu();
  }

  function quickTogglePaid(booking: Booking, nextIsPaid: boolean) {
    setBookings((prev) => prev.map((b) => (b.id === booking.id ? { ...b, isPaid: nextIsPaid } : b)));
    const fd = new FormData();
    fd.set('bookingId', booking.id);
    fd.set('status', booking.status);
    fd.set('isPaid', nextIsPaid ? 'true' : 'false');
    startTransition(() => paymentAction(fd));
    closeActionMenu();
  }

  async function quickDeleteBooking(booking: Booking) {
    closeActionMenu();
    if (!await confirm({ title: `Delete the booking of ${nameOf(booking)}?`, text: 'This cannot be undone. To keep a record, change the status to Cancelled instead.' })) return;
    const fd = new FormData();
    fd.set('bookingId', booking.id);
    startTransition(() => deleteAction(fd));
  }

  function moveDay(step: -1 | 1) {
    const next = new Date(`${selectedDate}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + step);
    setSelectedDate(next.toISOString().slice(0, 10));
  }

  function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    startTransition(() => editAction(fd));
  }

  const shown = status === 'ALL' ? bookings : bookings.filter((booking) => booking.status === status);
  const menuBooking = bookings.find((booking) => booking.id === openMenuId);
  const menuItem = 'flex min-h-10 w-full items-center px-4 text-left text-sm hover:bg-slate-50 disabled:opacity-50';

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Period" value={rangePreset} onChange={(e) => setRangePreset(e.target.value as RangePreset)} className="surface-input !w-auto !pr-9">
          {presetButtons.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
        {rangePreset === 'custom' ? (
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm">From<input type="date" value={customStartDate} onChange={(e) => setCustomStartDate(e.target.value || todayISO())} className="surface-input !w-auto" /></label>
            <label className="flex items-center gap-2 text-sm">To<input type="date" value={customEndDate} onChange={(e) => setCustomEndDate(e.target.value || todayISO())} className="surface-input !w-auto" /></label>
          </div>
        ) : (
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => moveDay(-1)} aria-label="Previous day" className="icon-btn"><ChevronLeft className="h-5 w-5" /></button>
            <input aria-label="Date" type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value || todayISO())} className="surface-input !w-auto" />
            <button type="button" onClick={() => moveDay(1)} aria-label="Next day" className="icon-btn"><ChevronRight className="h-5 w-5" /></button>
            {selectedDate !== todayISO() && <button type="button" onClick={() => setSelectedDate(todayISO())} className="btn-quiet">Today</button>}
          </div>
        )}
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="surface-input !w-auto !pr-9"><option value="ALL">Every status</option>{(Object.keys(STATUS) as Booking['status'][]).map((value) => <option key={value} value={value}>{STATUS[value].label}</option>)}</select>
        <button type="button" onClick={loadBookings} disabled={loading} aria-label="Refresh" title="Refresh" className="icon-btn sm:ml-auto"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
      </div>

      <dl className="glass-card grid grid-cols-2 sm:grid-cols-4 sm:divide-x sm:divide-[var(--border-muted)]">
        {([['Bookings', bookingsForSummary.length], ['Hours booked', Number(totalHours.toFixed(1))], ['Paid', paidBookingsCount], ['Not paid', unpaidBookingsCount]] as const).map(([label, value]) => <div key={label} className="px-5 py-4"><dt className="text-sm text-[var(--text-muted)]">{label}</dt><dd className="font-display text-2xl font-bold tabular-nums">{ready && !loadError ? value : '–'}</dd></div>)}
      </dl>

      {!ready ? <div role="status" className="h-60 animate-pulse rounded-2xl bg-slate-200/60"><span className="sr-only">Loading bookings</span></div>
        : loadError ? <LoadFailed onRetry={loadBookings} />
        : !shown.length ? <Empty title={bookings.length ? 'No bookings with this status' : rangePreset === 'day' ? 'No bookings on this day' : 'No bookings in these dates'} text="Choose another date to see more." />
        : (
        <ul className="glass-card divide-y divide-[var(--border-muted)]">
          {shown.map((booking) => {
            const total = Number.isFinite(booking.totalAmount) ? Number(booking.totalAmount) : Math.max(0, Math.round((booking.totalHours || 0) * Number(booking.hourlyRate || 30)));
            const saved = Number(booking.discountAmount || 0); const name = nameOf(booking);
            return (
              <li key={booking.id} className={`flex flex-wrap items-center gap-x-5 gap-y-3 p-4 sm:px-5 ${booking.status === 'CANCELLED' ? 'bg-slate-50 text-slate-500' : ''}`}>
                <div className="w-36 shrink-0 text-sm"><p className="font-semibold tabular-nums">{formatTime(booking.startTime)} – {formatTime(booking.endTime)}</p><p className="text-[var(--text-muted)]">{formatDate(booking.startTime)}</p></div>
                <button type="button" onClick={() => openEditModal(booking)} className="min-w-0 flex-1 basis-40 rounded text-left"><span dir="auto" className="block truncate font-bold hover:text-[var(--primary)]">{name}</span><span className="block truncate text-sm text-[var(--text-muted)]">{booking.facilityArea || 'No court'}</span></button>
                {booking.customerPhone && <a href={`tel:${booking.customerPhone.replace(/[^+\d]/g, '')}`} dir="ltr" className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-[var(--primary)] hover:underline lg:w-36"><Phone className="h-4 w-4 shrink-0" />{booking.customerPhone}</a>}
                <div className="flex shrink-0 flex-wrap gap-2 lg:w-48"><Chip tone={STATUS[booking.status].tone}>{STATUS[booking.status].label}</Chip>{booking.status !== 'CANCELLED' && (booking.isPaid ? <Chip tone="green">Paid</Chip> : <Chip tone="amber">Not paid</Chip>)}</div>
                <p className="shrink-0 text-right font-semibold tabular-nums lg:w-20">{formatCurrency(total)}{saved > 0 && <span className="block text-xs font-normal text-[var(--text-muted)]">{formatCurrency(saved)} off</span>}</p>
                <div className="ml-auto flex shrink-0 items-center gap-1 lg:w-36 lg:justify-end">
                  {booking.status === 'PENDING' && <button type="button" onClick={() => quickChangeStatus(booking, 'CONFIRMED')} className="btn-primary">Confirm</button>}
                  <button type="button" onClick={(e) => openActionMenu(booking.id, e.currentTarget)} aria-label={`More for ${name}`} aria-haspopup="menu" aria-expanded={openMenuId === booking.id} className="icon-btn"><MoreHorizontal className="h-5 w-5" /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {menuBooking && menuPosition && createPortal(
        <>
          <button type="button" aria-label="Close menu" onClick={closeActionMenu} className="fixed inset-0 z-[90] cursor-default" />
          <div role="menu" onKeyDown={(e) => { if (e.key === 'Escape') closeActionMenu(); }} className="fixed z-[100] w-56 overflow-y-auto rounded-xl border border-[var(--border-muted)] bg-white py-2 shadow-strong" style={{ top: menuPosition.top, left: menuPosition.left, transform: menuPosition.openUp ? 'translateY(-100%)' : undefined, maxHeight: menuPosition.maxHeight }}>
            <button autoFocus role="menuitem" type="button" onClick={() => { openEditModal(menuBooking); closeActionMenu(); }} className={menuItem}>Edit details</button>
            <button role="menuitem" type="button" onClick={() => quickTogglePaid(menuBooking, !menuBooking.isPaid)} className={menuItem}>{menuBooking.isPaid ? 'Mark as not paid' : 'Mark as paid'}</button>
            <button role="menuitem" type="button" disabled={printingId === menuBooking.id} onClick={() => { printBookingReceipt(menuBooking); closeActionMenu(); }} className={menuItem}>Print receipt</button>
            <div className="my-2 border-t border-[var(--border-muted)]" />
            {(Object.keys(STATUS) as Booking['status'][]).filter((status) => status !== menuBooking.status).map((status) => <button key={status} role="menuitem" type="button" onClick={() => quickChangeStatus(menuBooking, status)} className={menuItem}>Set to {STATUS[status].label.toLowerCase()}</button>)}
            <div className="my-2 border-t border-[var(--border-muted)]" />
            <button role="menuitem" type="button" onClick={() => void quickDeleteBooking(menuBooking)} className={`${menuItem} !text-red-700 hover:!bg-red-50`}>Delete booking</button>
          </div>
        </>,
        document.body,
      )}

      {editing && (
        <EditorPanel title="Edit booking" hint={(() => { const booking = bookings.find((row) => row.id === editing.bookingId); return booking && nameOf(booking); })()} onClose={() => setEditing(null)}>
          <PanelForm onSubmit={saveEdit} label="Save booking" pending={editPending} disabled={!editAvailability?.ok} error={editState.status === 'error' ? editState.message : undefined}>
            <input type="hidden" name="bookingId" value={editing.bookingId} />
            <Field label="Court"><input name="facilityArea" value={editing.facilityArea} onChange={(e) => setEditing((f) => (f ? { ...f, facilityArea: e.target.value } : null))} placeholder="Court 1" className="surface-input" /></Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Starts"><input type="datetime-local" name="startTime" value={editing.startTime} onChange={(e) => setEditing((f) => (f ? { ...f, startTime: e.target.value } : null))} className="surface-input" /></Field>
              <Field label="Ends"><input type="datetime-local" name="endTime" value={editing.endTime} onChange={(e) => setEditing((f) => (f ? { ...f, endTime: e.target.value } : null))} className="surface-input" /></Field>
            </div>
            <div role="status" className={`rounded-xl border px-4 py-3 text-sm ${availabilityToneClass}`}>
              <p className="font-semibold">{editAvailability?.message}</p>
              {editAvailability?.conflicts?.slice(0, 3).map((row) => <p key={row.id} className="mt-1">{bookingDisplayName(row)}: {formatTime(row.startTime)} – {formatTime(row.endTime)}</p>)}
              {(editAvailability?.conflicts?.length ?? 0) > 3 && <p className="mt-1">and {editAvailability!.conflicts.length - 3} more</p>}
            </div>
            <Field label="Status"><select name="status" value={editing.status} onChange={(e) => setEditing((f) => (f ? { ...f, status: e.target.value as Booking['status'] } : null))} className="surface-input">{(Object.keys(STATUS) as Booking['status'][]).map((status) => <option key={status} value={status}>{STATUS[status].label}</option>)}</select></Field>
            <Switch label="Paid" checked={editing.isPaid} onChange={(isPaid) => setEditing((f) => (f ? { ...f, isPaid } : null))} />
            <input type="hidden" name="isPaid" value={editing.isPaid ? 'true' : 'false'} />
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Discount"><select name="discountType" value={editing.discountType} onChange={(e) => setEditing((f) => (f ? { ...f, discountType: e.target.value } : null))} className="surface-input"><option value="NONE">No discount</option><option value="PERCENT">Percentage</option><option value="AMOUNT">Fixed amount (JOD)</option></select></Field>
              {editing.discountType !== 'NONE' && <Field label={editing.discountType === 'PERCENT' ? 'Percent off' : 'JOD off'}><input type="number" min={0} max={editing.discountType === 'PERCENT' ? 100 : undefined} step={1} name="discountValue" value={editing.discountValue} onChange={(e) => setEditing((f) => (f ? { ...f, discountValue: e.target.value } : null))} className="surface-input" /></Field>}
            </div>
            {editing.discountType !== 'NONE' && <Field label="Reason for the discount"><input name="discountReason" dir="auto" value={editing.discountReason} onChange={(e) => setEditing((f) => (f ? { ...f, discountReason: e.target.value } : null))} className="surface-input" /></Field>}
            <Field label="Notes"><textarea name="notes" dir="auto" rows={3} value={editing.notes} onChange={(e) => setEditing((f) => (f ? { ...f, notes: e.target.value } : null))} className="surface-input" /></Field>
          </PanelForm>
        </EditorPanel>
      )}
    </>
  );
}
