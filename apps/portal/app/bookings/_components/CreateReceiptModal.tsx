'use client';

import { useState } from 'react';
import { Button, Input, Modal, Select } from '../../_components/ui';
import { chosenDayToIso, formatAmmanDateKey } from '../../../../../lib/ammanTime';
import { formatDocumentWhen, joinDocumentText, openDocument, type PrintDocument } from '../../../../../lib/printDocument';
import { bookingsApi, financeApi, getFirstCompany, type BookingOverviewRow, type BookingPaymentMethod, type BookingPaymentsResponse } from '../../../lib/portalApi';

const METHODS = [{ value: 'CASH', label: 'Cash' }, { value: 'CARD', label: 'Card' }, { value: 'ONLINE', label: 'Online' }, { value: 'TRANSFER', label: 'Transfer' }];

type Props = {
  onClose: () => void;
  onSaved: () => void;
  bookings: BookingOverviewRow[];
  bookingId?: string;
  bookingReceipt: (bookingId: string, saved: Pick<BookingPaymentsResponse, 'payments' | 'financials'> & { paymentId?: string }) => PrintDocument | null;
};

/** Money already received: as a payment on a booking, or on its own for anything else. */
export function CreateReceiptModal({ onClose, onSaved, bookings, bookingId = '', bookingReceipt }: Props) {
  const due = bookings.filter((row) => row.status !== 'CANCELLED' && row.financials.remainingAmount > 0);
  const [chosen, setChosen] = useState(due.some((row) => row.id === bookingId) ? bookingId : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ text: string; open: () => void } | null>(null);
  const booking = due.find((row) => row.id === chosen);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || done) return;
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) || '').trim();
    const amount = Number(read('amount'));
    if (!Number.isSafeInteger(amount) || amount <= 0) { setError('Enter an amount in whole Jordanian dinars greater than zero.'); return; }
    if (booking && amount > booking.financials.remainingAmount) { setError(`Only JOD ${booking.financials.remainingAmount} is left to pay on this booking.`); return; }
    const date = read('date');
    if (date > formatAmmanDateKey(new Date())) { setError('A receipt cannot have a future date.'); return; }
    const paidAt = chosenDayToIso(date);
    setBusy(true); setError('');
    try {
      let open: () => void;
      if (booking) {
        const saved = await bookingsApi.addPayment(booking.id, { amount, method: read('method') as BookingPaymentMethod, status: 'PAID', transactionRef: read('reference') || null, paidAt });
        const receipt = bookingReceipt(booking.id, saved);
        open = () => { if (receipt) openDocument(receipt, false); };
      } else {
        const company = await getFirstCompany();
        if (!company) throw new Error('Company information is unavailable.');
        const description = joinDocumentText(read('description'), read('descriptionAr')); const reference = read('reference');
        const saved = await financeApi.invoices.create({
          companyId: company.id, clientName: read('clientName'), description, invoiceSource: 'RECEIPT', paymentMethod: read('method'),
          lineItems: [{ description, quantity: 1, unitPrice: amount, lineTotal: amount }],
          amount, amountPaid: amount, subtotal: amount, currency: 'JOD', status: 'PAID', issuedAt: paidAt, paidAt, notes: reference ? `Reference: ${reference}` : undefined,
        }) as { id?: string };
        if (!saved?.id) throw new Error('The receipt was not returned. Check Financials before trying again.');
        open = () => { window.open(`/invoices/${encodeURIComponent(saved.id!)}`, '_blank', 'noopener'); };
      }
      setDone({ text: `Receipt for JOD ${amount} is saved.`, open });
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the receipt.');
    } finally {
      setBusy(false);
    }
  }

  return <Modal open onClose={onClose} title="Create receipt" size="lg">
    {done ? <div className="space-y-4">
      <p role="status">{done.text}</p>
      <div className="flex gap-2"><Button onClick={done.open}>Open receipt</Button><Button variant="secondary" onClick={onClose}>Done</Button></div>
    </div> : <form onSubmit={submit} className="space-y-4">
      {error && <p role="alert" className="text-ui-danger">{error}</p>}
      <Select label="What was paid for" value={chosen} onChange={(event) => { setChosen(event.target.value); setError(''); }}>
        <option value="">Something else (no booking)</option>
        {due.map((row) => <option key={row.id} value={row.id}>{row.customerName || row.customerPhone || 'Customer'}, {row.facilityArea || 'court'}, {formatDocumentWhen(row.startTime, row.endTime)} (JOD {row.financials.remainingAmount} left)</option>)}
      </Select>
      {!booking && <>
        <Input label="Received from" name="clientName" required maxLength={120} />
        <Input label="Paid for" name="description" required maxLength={200} />
        <Input label="Paid for, in Arabic (optional) / مقابل" name="descriptionAr" dir="rtl" lang="ar" maxLength={200} />
      </>}
      <Input key={chosen} label="Amount received (whole JOD)" name="amount" type="number" min="1" step="1" required defaultValue={booking?.financials.remainingAmount} />
      <Select label="Payment method" name="method" options={METHODS} />
      <Input label="Receipt date (optional)" name="date" type="date" max={formatAmmanDateKey(new Date())} hint="Leave empty for today." />
      <Input label="Reference (optional)" name="reference" maxLength={100} />
      <p className="text-sm text-ui-textMuted">{booking ? 'This saves the payment on the booking.' : 'Only the bookings shown on this page are listed. For a booking, choose it above, so the payment counts on the booking.'}</p>
      <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" isLoading={busy}>Create receipt</Button></div>
    </form>}
  </Modal>;
}
