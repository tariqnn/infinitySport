'use client';

import { useState, useEffect } from 'react';
import { Modal, Input, Select, Textarea, Button } from '../../_components/ui';
import { bookingsApi, classesApi, coachesApi, membersApi, getFirstCompany } from '../../../lib/portalApi';
import { useRouter } from 'next/navigation';
import { PrinterIcon } from '@heroicons/react/24/outline';

export function EditBookingModal({ open, booking, onClose, onPrintReceipt }: { open: boolean; booking: any; onClose: () => void; onPrintReceipt: () => void }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [classes, setClasses] = useState<any[]>([]);
  const [coaches, setCoaches] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);

  useEffect(() => {
    if (open) {
      loadOptions();
    }
  }, [open]);

  async function loadOptions() {
    try {
      const company = await getFirstCompany();
      const [classesData, coachesData, membersData] = await Promise.all([
        classesApi.list(company?.id),
        coachesApi.list(company?.id),
        membersApi.list(company?.id),
      ]);
      setClasses(classesData);
      setCoaches(coachesData);
      setMembers(membersData);
    } catch (error) {
      console.error('Failed to load options:', error);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);

    try {
      const startTime = new Date(`${formData.get('date')}T${formData.get('startTime')}`);
      const endTime = new Date(`${formData.get('date')}T${formData.get('endTime')}`);

      await bookingsApi.update(booking.id, {
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        facilityArea: formData.get('facilityArea') ? String(formData.get('facilityArea')) : undefined,
        status: String(formData.get('status')),
        isPaid: formData.get('isPaid') === 'on',
        discountType: String(formData.get('discountType') || 'NONE'),
        discountValue: formData.get('discountValue') ? Number(formData.get('discountValue')) : null,
        discountReason: formData.get('discountReason') ? String(formData.get('discountReason')) : null,
        notes: formData.get('notes') ? String(formData.get('notes')) : undefined,
        ...(formData.get('classId') && { class: { connect: { id: String(formData.get('classId')) } } }),
        ...(formData.get('coachId') && { coach: { connect: { id: String(formData.get('coachId')) } } }),
        ...(formData.get('memberId') && { member: { connect: { id: String(formData.get('memberId')) } } }),
      });

      router.refresh();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to update booking');
    } finally {
      setLoading(false);
    }
  }

  const startTime = new Date(booking.startTime);
  const endTime = new Date(booking.endTime);
  const date = startTime.toISOString().split('T')[0];
  const startTimeStr = startTime.toTimeString().slice(0, 5);
  const endTimeStr = endTime.toTimeString().slice(0, 5);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit Booking"
      size="xl"
      footer={
        <div className="flex w-full flex-wrap justify-end gap-2 sm:w-auto">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" variant="secondary" onClick={onPrintReceipt} leadingIcon={<PrinterIcon className="h-4 w-4" />}>
            Print Receipt
          </Button>
          <Button type="submit" form="edit-booking-form" isLoading={loading}>
            Save Changes
          </Button>
        </div>
      }
    >
      <form id="edit-booking-form" onSubmit={handleSubmit} className="space-y-5">
        <div className="rounded-2xl border border-ui-border bg-ui-subtle/70 px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ui-textMuted">Booking details</p>
          <p className="mt-1 text-base font-semibold text-ui-textPrimary">
            {booking.customerName || (booking.member ? `${booking.member.firstName} ${booking.member.lastName}` : 'Guest booking')}
          </p>
          <p className="mt-0.5 text-sm text-ui-textMuted">
            {booking.financials?.totalAmount != null ? `Current total · ${Number(booking.financials.totalAmount).toLocaleString()} JOD` : (booking.facilityArea || 'Court not selected')}
          </p>
        </div>

        {error && (
          <div className="rounded-lg bg-ui-danger/10 p-3 text-sm text-ui-danger">
            {error}
          </div>
        )}

        <section className="rounded-2xl border border-ui-border bg-ui-subtle/45 p-4 sm:p-5">
          <div className="mb-4">
            <h4 className="text-sm font-semibold text-ui-textPrimary">Schedule & court</h4>
            <p className="mt-0.5 text-xs text-ui-textMuted">Choose the booking date, time, and facility.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Input label="Date *" name="date" type="date" required defaultValue={date} />
            <Input label="Start time *" name="startTime" type="time" required defaultValue={startTimeStr} />
            <Input label="End time *" name="endTime" type="time" required defaultValue={endTimeStr} />
            <div className="sm:col-span-2 lg:col-span-3">
              <Input label="Facility area" name="facilityArea" placeholder="Court or facility" defaultValue={booking.facilityArea || ''} />
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-ui-border bg-ui-subtle/45 p-4 sm:p-5">
          <div className="mb-4">
            <h4 className="text-sm font-semibold text-ui-textPrimary">People & class</h4>
            <p className="mt-0.5 text-xs text-ui-textMuted">These links are optional.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Class" name="classId" options={[{ value: '', label: 'None' }, ...classes.map((c) => ({ value: c.id, label: c.name }))]} defaultValue={booking.classId || ''} />
            <Select label="Coach" name="coachId" options={[{ value: '', label: 'None' }, ...coaches.map((c) => ({ value: c.id, label: `${c.firstName} ${c.lastName}` }))]} defaultValue={booking.coachId || ''} />
            <div className="sm:col-span-2">
              <Select label="Member" name="memberId" options={[{ value: '', label: 'None' }, ...members.map((m) => ({ value: m.id, label: `${m.firstName} ${m.lastName}` }))]} defaultValue={booking.memberId || ''} />
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-ui-border bg-ui-subtle/45 p-4 sm:p-5">
          <div className="mb-4">
            <h4 className="text-sm font-semibold text-ui-textPrimary">Status & payment</h4>
            <p className="mt-0.5 text-xs text-ui-textMuted">Set the booking state and record whether payment was received.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
            <Select label="Status *" name="status" required options={[
              { value: 'PENDING', label: 'Pending' },
              { value: 'CONFIRMED', label: 'Confirmed' },
              { value: 'CANCELLED', label: 'Cancelled' },
              { value: 'COMPLETED', label: 'Completed' },
            ]} defaultValue={booking.status} />
            <label htmlFor="isPaid" className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border border-ui-border bg-[#101c2b] px-4 py-3 text-sm font-medium text-ui-textPrimary">
              <input type="checkbox" name="isPaid" id="isPaid" defaultChecked={booking.isPaid || false} className="h-4 w-4 rounded border-ui-border text-brand-tealAccent focus:ring-brand-tealAccent/40" />
              Payment received
            </label>
          </div>
        </section>

        <section className="rounded-2xl border border-brand-tealAccent/25 bg-brand-tealAccent/[0.045] p-4 sm:p-5">
          <div className="mb-4">
            <h4 className="text-sm font-semibold text-ui-textPrimary">Discount</h4>
            <p className="mt-0.5 text-xs text-ui-textMuted">Apply a percentage or fixed JOD reduction to the booking.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Discount type" name="discountType" options={[{ value: 'NONE', label: 'No discount' }, { value: 'PERCENT', label: 'Percentage' }, { value: 'AMOUNT', label: 'Fixed JOD amount' }]} defaultValue={booking.financials?.discountType || booking.discountType || 'NONE'} />
            <Input label="Discount value" name="discountValue" type="number" min="0" step="1" placeholder="Enter % or JOD" defaultValue={booking.financials?.discountValue ?? booking.discountValue ?? ''} />
            <div className="sm:col-span-2">
              <Input label="Reason (Optional)" name="discountReason" placeholder="Promotion, family rate, or other reason" defaultValue={booking.financials?.discountReason || booking.discountReason || ''} />
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-ui-border bg-ui-subtle/45 p-4 sm:p-5">
          <h4 className="mb-3 text-sm font-semibold text-ui-textPrimary">Notes</h4>
          <Textarea label="Internal notes (Optional)" name="notes" rows={3} placeholder="Add a note for the team" defaultValue={booking.notes || ''} />
        </section>
      </form>
    </Modal>
  );
}

