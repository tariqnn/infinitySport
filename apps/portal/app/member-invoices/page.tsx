'use client';

import { useState } from 'react';
import Link from 'next/link';
import { meApi, type MemberInvoiceRow } from '../../lib/portalApi';
import { Button } from '../_components/ui';

function money(amount: number, currency: string) {
  return `${Number(amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

export default function MemberInvoicesPage() {
  const [email, setEmail] = useState('');
  const [invoices, setInvoices] = useState<MemberInvoiceRow[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLoad() {
    const e = email.trim();
    if (!e) {
      setError('Enter the email used at registration.');
      return;
    }
    setLoading(true);
    setError(null);
    setInvoices(null);
    try {
      setInvoices(await meApi.getInvoices(e));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load invoices.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-5xl space-y-7 pb-10">
      <header className="rounded-3xl border border-ui-border bg-gradient-to-br from-white via-white to-blue-50/70 p-6 shadow-sm sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-brand-primaryBlue">Account documents</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ui-textPrimary">Invoices & receipts</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ui-textMuted">
          Find payment documents linked to your registration email. Each document opens in a clean, print-ready format.
        </p>
      </header>

      <section className="rounded-2xl border border-ui-border bg-ui-surface p-5 shadow-sm sm:p-6" aria-labelledby="lookup-heading">
        <h2 id="lookup-heading" className="font-semibold text-ui-textPrimary">Find your documents</h2>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <label className="sr-only" htmlFor="invoice-email">Registration email</label>
          <input
            id="invoice-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleLoad()}
            placeholder="Email used at registration"
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-ui-border bg-white px-4 py-2.5 text-ui-textPrimary shadow-sm outline-none transition focus:border-brand-primaryBlue focus:ring-4 focus:ring-blue-100"
          />
          <Button variant="primary" onClick={handleLoad} disabled={loading}>
            {loading ? 'Loading…' : 'Find documents'}
          </Button>
        </div>
        {error && <p role="alert" className="mt-3 text-sm font-medium text-ui-danger">{error}</p>}
      </section>

      {invoices && (
        <section className="overflow-hidden rounded-2xl border border-ui-border bg-ui-surface shadow-sm" aria-labelledby="results-heading">
          <div className="flex items-center justify-between border-b border-ui-border px-5 py-4 sm:px-6">
            <div>
              <h2 id="results-heading" className="font-semibold text-ui-textPrimary">Your documents</h2>
              <p className="mt-1 text-sm text-ui-textMuted">{invoices.length} {invoices.length === 1 ? 'document' : 'documents'}</p>
            </div>
          </div>
          {invoices.length === 0 ? (
            <p className="p-8 text-center text-sm text-ui-textMuted">No invoices were found for this email.</p>
          ) : (
            <ul className="divide-y divide-ui-border">
              {invoices.map((inv) => (
                <li key={inv.id} className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ui-textPrimary">{inv.invoiceNumber}</span>
                      <span className={inv.status === 'Refunded'
                        ? 'rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-ui-danger'
                        : 'rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800'}>
                        {inv.status}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-ui-textMuted">
                      {[inv.packageName, new Date(inv.date).toLocaleDateString()].filter(Boolean).join(' · ')}
                    </p>
                    <p className="mt-2 text-lg font-bold tabular-nums text-ui-textPrimary">{money(inv.amount, inv.currency)}</p>
                  </div>
                  <Link
                    href={`/receipts/${inv.id}`}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-ui-border bg-white px-4 text-sm font-semibold text-ui-textPrimary shadow-sm transition hover:border-brand-primaryBlue hover:text-brand-primaryBlue focus:outline-none focus:ring-4 focus:ring-blue-100"
                  >
                    View / print
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <p className="text-center text-xs text-ui-textMuted">Your portal documents reflect the same registration and payment records used by the mobile app.</p>
    </main>
  );
}
