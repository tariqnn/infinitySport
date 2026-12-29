'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { DocumentTextIcon, PlusIcon } from '@heroicons/react/24/outline';
import { formatAmmanDateKey } from '../../../../../lib/ammanTime';
import { formatDocumentAmount, formatDocumentDate, openDocument, type PrintDocument } from '../../../../../lib/printDocument';
import type { PortalDocumentRow } from '../../api/portal/documents/route';
import { bookingsApi, type BookingPaymentsResponse } from '../../../lib/portalApi';
import { Badge, Button, Card, CardBody, CardHeader, Input, Select } from '../../_components/ui';

type Props = {
  /** Changes when something new was made, so the list is read again. */
  version: number;
  receiptNumber: (bookingId: string, paymentId: string, date: string) => string;
  bookingReceipt: (saved: BookingPaymentsResponse, paymentId: string) => PrintDocument | null;
  onCreateInvoice: () => void;
  onCreateReceipt: () => void;
};

const STEP = 50;
const statusOf = (row: PortalDocumentRow): { label: string; variant: 'success' | 'warning' | 'danger' | 'neutral' } => {
  if (row.status === 'REFUNDED') return { label: 'Refunded', variant: 'warning' };
  if (row.status === 'CANCELLED') return { label: 'Cancelled', variant: 'danger' };
  if (row.kind !== 'invoice' || row.status === 'PAID') return { label: 'Paid', variant: 'success' };
  if (row.paid > 0) return { label: 'Part paid', variant: 'warning' };
  return row.status === 'DRAFT' ? { label: 'Draft', variant: 'neutral' } : { label: row.status === 'OVERDUE' ? 'Overdue' : 'Not paid', variant: row.status === 'OVERDUE' ? 'danger' : 'warning' };
};

/** Every invoice and receipt that was ever made, to find and open again. */
export function InvoicesTab({ version, receiptNumber, bookingReceipt, onCreateInvoice, onCreateReceipt }: Props) {
  const [rows, setRows] = useState<PortalDocumentRow[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [shown, setShown] = useState(STEP);
  const [opening, setOpening] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const response = await fetch('/api/portal/documents', { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'The list could not be loaded.');
      setRows((result.rows as PortalDocumentRow[]).map((row) => (row.bookingId ? { ...row, number: receiptNumber(row.bookingId, row.id, row.date) } : row)));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The list could not be loaded.'); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { void load(); }, [load, version]);

  const found = useMemo(() => {
    const wanted = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return (rows ?? []).filter((row) => {
      if (kind === 'invoice' ? row.kind !== 'invoice' : kind === 'receipt' ? row.kind === 'invoice' : false) return false;
      const day = formatAmmanDateKey(new Date(row.date));
      if ((from && day < from) || (to && day > to)) return false;
      const text = `${row.number} ${row.customer} ${row.description} ${row.amount}`.toLowerCase();
      return wanted.every((word) => text.includes(word));
    });
  }, [rows, search, kind, from, to]);
  useEffect(() => { setShown(STEP); }, [search, kind, from, to]);

  async function open(row: PortalDocumentRow) {
    if (!row.bookingId) { window.open(`/invoices/${encodeURIComponent(row.id)}`, '_blank', 'noopener'); return; }
    setOpening(row.id); setError('');
    try {
      const receipt = bookingReceipt(await bookingsApi.getPayments(row.bookingId), row.id);
      if (!receipt) throw new Error('This receipt could not be opened.');
      openDocument(receipt, false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'This receipt could not be opened.'); } finally { setOpening(''); }
  }

  return <Card className="min-w-0 rounded-xl border border-ui-border bg-ui-surface shadow-sm">
    <CardHeader className="border-b border-ui-border px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-lg font-semibold text-ui-textPrimary">Invoices and receipts</h2><p className="text-sm text-ui-textMuted">Everything that was made, newest first. Open one to print it again.</p></div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={onCreateReceipt} leadingIcon={<PlusIcon className="h-4 w-4" />}>New receipt</Button>
          <Button onClick={onCreateInvoice} leadingIcon={<PlusIcon className="h-4 w-4" />}>New invoice</Button>
        </div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr]">
        <Input label="Search" type="search" placeholder="Name, number, description or amount" value={search} onChange={(event) => setSearch(event.target.value)} />
        <Select label="Show" value={kind} onChange={(event) => setKind(event.target.value)} options={[{ value: 'all', label: 'Invoices and receipts' }, { value: 'invoice', label: 'Invoices only' }, { value: 'receipt', label: 'Receipts only' }]} />
        <Input label="From" type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} />
        <Input label="To" type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} />
      </div>
    </CardHeader>
    <CardBody className="p-0">
      {error && <div role="alert" className="flex items-center justify-between gap-3 px-6 py-4 text-sm text-ui-danger">{error}<Button variant="secondary" onClick={() => void load()}>Try again</Button></div>}
      {!rows ? !error && <p role="status" className="px-6 py-10 text-center text-sm text-ui-textMuted">Loading invoices…</p>
        : !found.length ? <div className="flex flex-col items-center gap-2 px-6 py-12 text-center"><DocumentTextIcon className="h-9 w-9 text-ui-textMuted" /><p className="font-semibold text-ui-textPrimary">{rows.length ? 'Nothing matches' : 'No invoices or receipts yet'}</p>{rows.length > 0 && <Button variant="secondary" onClick={() => { setSearch(''); setKind('all'); setFrom(''); setTo(''); }}>Clear search</Button>}</div>
          : <>
            <p role="status" className="px-6 pt-4 text-xs text-ui-textMuted">{found.length} found</p>
            <ul className="divide-y divide-ui-border">{found.slice(0, shown).map((row) => {
              const status = statusOf(row);
              return <li key={`${row.kind}-${row.id}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-6 py-3.5 md:grid-cols-[210px_1fr_110px_110px_auto]">
                <div className="min-w-0"><p className="truncate font-semibold text-ui-textPrimary">{row.kind === 'invoice' ? 'Invoice' : 'Receipt'}</p><p className="truncate text-xs text-ui-textMuted">{row.number || 'No number'}</p></div>
                <div className="order-3 col-span-2 min-w-0 md:order-none md:col-span-1"><p dir="auto" className="truncate text-left text-ui-textPrimary">{row.customer || 'No name'}</p><p dir="auto" className="truncate text-left text-xs text-ui-textMuted">{row.description}</p></div>
                <p className="order-4 text-sm text-ui-textMuted md:order-none">{formatDocumentDate(row.date)}</p>
                <div className="order-5 text-right md:order-none"><p className="font-semibold tabular-nums text-ui-textPrimary">{formatDocumentAmount(row.amount)} JOD</p><Badge variant={status.variant}>{status.label}</Badge></div>
                <Button variant="secondary" className="order-2 md:order-none" isLoading={opening === row.id} onClick={() => void open(row)} aria-label={`Open ${row.number || row.customer}`}>Open</Button>
              </li>;
            })}</ul>
            {found.length > shown && <div className="p-4 text-center"><Button variant="secondary" onClick={() => setShown(shown + STEP)}>Show more ({found.length - shown})</Button></div>}
          </>}
    </CardBody>
  </Card>;
}
