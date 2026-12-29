'use client';

import { useState } from 'react';
import { Button, Input, Modal, Textarea } from '../../_components/ui';
import { chosenDayToIso } from '../../../../../lib/ammanTime';
import { joinDocumentText } from '../../../../../lib/printDocument';
import { financeApi, getFirstCompany } from '../../../lib/portalApi';

export function StandaloneInvoiceModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<{ id: string; number?: string } | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || created) return;
    const form = new FormData(event.currentTarget);
    const amount = Number(form.get('amount'));
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      setError('Enter an amount in whole Jordanian dinars greater than zero.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const company = await getFirstCompany();
      if (!company) throw new Error('Company information is unavailable.');
      const description = joinDocumentText(String(form.get('description') || ''), String(form.get('descriptionAr') || ''));
      const result = await financeApi.invoices.create({
        companyId: company.id,
        clientName: String(form.get('clientName') || '').trim(),
        clientEmail: String(form.get('clientEmail') || '').trim() || undefined,
        description,
        lineItems: [{ description, quantity: 1, unitPrice: amount, lineTotal: amount }],
        amount, subtotal: amount, currency: 'JOD', status: 'DRAFT',
        issuedAt: chosenDayToIso(String(form.get('issueDate') || '')),
        dueDate: String(form.get('dueDate') || '') || undefined,
        notes: String(form.get('notes') || '').trim() || undefined,
      }) as { id: string; number?: string };
      if (!result?.id) throw new Error('The invoice was not returned. Check invoices before trying again.');
      setCreated(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the invoice.');
    } finally {
      setBusy(false);
    }
  }

  return <Modal open={open} onClose={onClose} title="Create invoice" size="lg">
    {created ? <div className="space-y-4">
      <p role="status">Invoice {created.number || ''} was created.</p>
      <a className="font-semibold text-brand-primaryBlue underline" href={`/invoices/${encodeURIComponent(created.id)}`} target="_blank" rel="noopener noreferrer">Open invoice</a>
      <div><Button onClick={onClose}>Done</Button></div>
    </div> : <form onSubmit={submit} className="space-y-4">
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <Input label="Customer name" name="clientName" required />
      <Input label="Customer email (optional)" name="clientEmail" type="email" />
      <Input label="Description" name="description" required />
      <Input label="Description in Arabic (optional) / الوصف" name="descriptionAr" dir="rtl" lang="ar" />
      <Input label="Amount (whole JOD)" name="amount" type="number" min="1" step="1" required />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Invoice date (optional)" name="issueDate" type="date" hint="Leave empty for today." />
        <Input label="Due date (optional)" name="dueDate" type="date" />
      </div>
      <Textarea label="Notes (optional)" name="notes" rows={3} />
      <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" isLoading={busy}>Create invoice</Button></div>
    </form>}
  </Modal>;
}
