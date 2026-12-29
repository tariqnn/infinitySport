'use client';

import { useState, useEffect } from 'react';
import { Modal, Input, Select, Textarea, Button } from '../../_components/ui';
import { bookingsApi, classesApi, coachesApi, membersApi, getFirstCompany } from '../../../lib/portalApi';
import { useRouter } from 'next/navigation';
import { formatAmmanDateKey, parseAmmanDateTime } from '../../../../../lib/ammanTime';

export function CreateBookingModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdWarnings, setCreatedWarnings] = useState<string[] | null>(null);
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
    const company = await getFirstCompany();

    if (!company) {
      setError('No company found. Please create a company first.');
      setLoading(false);
      return;
    }

    try {
      const date = String(formData.get('date') || '');
      const startTime = parseAmmanDateTime(date, String(formData.get('startTime') || ''));
      const endTime = parseAmmanDateTime(date, String(formData.get('endTime') || ''));
      if (!startTime || !endTime || endTime <= startTime) throw new Error('Choose valid times with the end after the start.');

      const result = await bookingsApi.create({
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        customerName: String(formData.get('customerName') || '').trim() || undefined,
        customerPhone: String(formData.get('customerPhone') || '').trim() || undefined,
        customerEmail: String(formData.get('customerEmail') || '').trim() || undefined,
        facilityArea: formData.get('facilityArea') ? String(formData.get('facilityArea')) : undefined,
        status: String(formData.get('status') || 'PENDING'),
        notes: formData.get('notes') ? String(formData.get('notes')) : undefined,
        discountType: String(formData.get('discountType') || 'NONE'),
        discountValue: formData.get('discountValue') ? Number(formData.get('discountValue')) : null,
        discountReason: formData.get('discountReason') ? String(formData.get('discountReason')) : null,
        company: { connect: { id: company.id } },
        ...(formData.get('classId') && { class: { connect: { id: String(formData.get('classId')) } } }),
        ...(formData.get('coachId') && { coach: { connect: { id: String(formData.get('coachId')) } } }),
        ...(formData.get('memberId') && { member: { connect: { id: String(formData.get('memberId')) } } }),
      }) as { warnings?: string[] };

      router.refresh();
      if (result.warnings?.length) setCreatedWarnings(result.warnings);
      else onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to create booking');
    } finally {
      setLoading(false);
    }
  }

  const today = formatAmmanDateKey(new Date());

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New Booking"
      size="lg"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {!createdWarnings && <Button type="submit" form="create-booking-form" isLoading={loading}>
            Create Booking
          </Button>}
        </>
      }
    >
      {createdWarnings ? <div role="status" className="rounded-lg bg-amber-50 p-4 text-amber-900"><p>Booking created.</p>{createdWarnings.map(warning => <p key={warning}>{warning}</p>)}</div> : <form id="create-booking-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg bg-ui-danger/10 p-3 text-sm text-ui-danger">
            {error}
          </div>
        )}

        <Input label="Customer name" name="customerName" />
        <Input label="Customer phone" name="customerPhone" type="tel" />
        <Input label="Customer email (optional)" name="customerEmail" type="email" />
        <Input label="Date (Amman time) *" name="date" type="date" required defaultValue={today} />
        <div className="grid grid-cols-2 gap-4">
          <Input label="Start Time *" name="startTime" type="time" required />
          <Input label="End Time *" name="endTime" type="time" required />
        </div>
        <Select label="Court *" name="facilityArea" required options={[
          { value: '', label: 'Select a court' },
          { value: 'Basketball AC', label: 'Basketball AC' },
          { value: 'Basketball 3x3', label: 'Basketball 3x3' },
          { value: 'Padel', label: 'Padel' },
          { value: 'Volleyball', label: 'Volleyball' },
        ]} />
        <Select
          label="Class (Optional)"
          name="classId"
          options={[
            { value: '', label: 'None' },
            ...classes.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
        <Select
          label="Coach (Optional)"
          name="coachId"
          options={[
            { value: '', label: 'None' },
            ...coaches.map((c) => ({ value: c.id, label: `${c.firstName} ${c.lastName}` })),
          ]}
        />
        <Select
          label="Member (Optional)"
          name="memberId"
          options={[
            { value: '', label: 'None' },
            ...members.map((m) => ({ value: m.id, label: `${m.firstName} ${m.lastName}` })),
          ]}
        />
        <Select
          label="Status *"
          name="status"
          required
          options={[
            { value: 'PENDING', label: 'Pending' },
            { value: 'CONFIRMED', label: 'Confirmed' },
            { value: 'CANCELLED', label: 'Cancelled' },
          ]}
          defaultValue="PENDING"
        />
        <div className="grid grid-cols-2 gap-4">
          <Select label="Discount" name="discountType" options={[{ value: 'NONE', label: 'No discount' }, { value: 'PERCENT', label: 'Percentage' }, { value: 'AMOUNT', label: 'Fixed JOD amount' }]} defaultValue="NONE" />
          <Input label="Discount value" name="discountValue" type="number" min="0" step="1" placeholder="% or JOD" />
        </div>
        <Input label="Discount reason (Optional)" name="discountReason" placeholder="e.g. promotion" />
        <Textarea label="Notes" name="notes" rows={3} />
      </form>}
    </Modal>
  );
}

