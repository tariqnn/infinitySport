'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { BanknotesIcon, PlusIcon, UserGroupIcon } from '@heroicons/react/24/outline';
import { Button, Card, CardBody, DataTable, Input, KPIStatCard, Modal, PageHeader, Select } from '../_components/ui';
import { financeApi, getFirstCompany, type CashBookTransactionRow } from '../../lib/portalApi';
import { formatAmmanDateKey } from '../../../../lib/ammanTime';

/**
 * Salary payments are saved as cash book expenses in one category, so the money
 * is counted once and also shows in Financials.
 */
const CATEGORY = 'Staff salaries';
const SEPARATOR = ' | ';
const METHODS = ['Cash', 'Bank transfer', 'CliQ', 'Cheque'];
const parse = (row: CashBookTransactionRow) => { const [employee = '', method = '', ...rest] = (row.note ?? '').split(SEPARATOR); return { employee: employee || 'No name', method, note: rest.join(SEPARATOR) }; };
const clean = (value: FormDataEntryValue | null) => String(value ?? '').replaceAll('|', '/').trim();
const money = (value: number) => `JOD ${value.toLocaleString('en-US')}`;

export default function SalariesPage() {
  const today = formatAmmanDateKey(new Date());
  const [companyId, setCompanyId] = useState('');
  const [rows, setRows] = useState<CashBookTransactionRow[] | null>(null);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<CashBookTransactionRow | 'new' | null>(null);
  const [removing, setRemoving] = useState<CashBookTransactionRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const company = await getFirstCompany() as { id?: string } | null;
      if (!company?.id) throw new Error('No company was found.');
      setCompanyId(company.id);
      const all = await financeApi.cashBookTransactions.list({ companyId: company.id, type: 'EXPENSE' });
      setRows(all.filter(row => row.categoryName === CATEGORY));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Salaries could not be loaded.'); setRows(current => current ?? []); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const shown = useMemo(() => (rows ?? []).filter(row => (!month || formatAmmanDateKey(new Date(row.date)).startsWith(month)) && (row.note ?? '').toLowerCase().includes(search.trim().toLowerCase())), [rows, month, search]);
  const names = useMemo(() => Array.from(new Set((rows ?? []).map(row => parse(row).employee))).sort(), [rows]);
  const total = shown.reduce((sum, row) => sum + row.amount, 0);

  async function categoryId() {
    const find = async () => (await financeApi.cashBookCategories.list(companyId, 'EXPENSE')).find(row => row.name === CATEGORY)?.id;
    const existing = await find(); if (existing) return existing;
    try { return (await financeApi.cashBookCategories.create({ companyId, type: 'EXPENSE', name: CATEGORY })).id; }
    catch (cause) { const created = await find(); if (created) return created; throw cause; }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (saving || !editing) return;
    const form = new FormData(event.currentTarget); const amount = Number(form.get('amount'));
    if (!Number.isInteger(amount) || amount <= 0) { setFormError('Enter the amount in whole dinars.'); return; }
    if (!clean(form.get('employee'))) { setFormError('Enter the employee name.'); return; }
    setSaving(true); setFormError('');
    try {
      const data = { amount, date: `${form.get('date')}T09:00:00.000Z`, note: [clean(form.get('employee')), clean(form.get('method')), clean(form.get('note'))].filter((value, index) => value || index < 2).join(SEPARATOR) };
      if (editing === 'new') await financeApi.cashBookTransactions.create({ ...data, companyId, type: 'EXPENSE', categoryId: await categoryId() });
      else await financeApi.cashBookTransactions.update(editing.id, data);
      setEditing(null); await load();
    } catch (cause) { setFormError(cause instanceof Error ? cause.message : 'The payment could not be saved.'); } finally { setSaving(false); }
  }

  async function remove() {
    if (!removing || saving) return; setSaving(true);
    try { await financeApi.cashBookTransactions.delete(removing.id); setRemoving(null); await load(); }
    catch (cause) { setRemoving(null); setError(cause instanceof Error ? cause.message : 'The payment could not be deleted.'); } finally { setSaving(false); }
  }

  const current = editing && editing !== 'new' ? { ...parse(editing), amount: editing.amount, date: formatAmmanDateKey(new Date(editing.date)) } : { employee: '', method: 'Cash', note: '', amount: undefined, date: today };
  const columns = [
    { id: 'employee', header: 'Employee', render: (row: CashBookTransactionRow) => <span className="font-semibold" dir="auto">{parse(row).employee}</span> },
    { id: 'date', header: 'Paid on', render: (row: CashBookTransactionRow) => formatAmmanDateKey(new Date(row.date)) },
    { id: 'method', header: 'Method', render: (row: CashBookTransactionRow) => parse(row).method || '-' },
    { id: 'note', header: 'Note', render: (row: CashBookTransactionRow) => <span dir="auto">{parse(row).note || '-'}</span> },
    { id: 'amount', header: 'Amount', render: (row: CashBookTransactionRow) => <span className="font-semibold">{money(row.amount)}</span> },
    { id: 'actions', header: 'Actions', render: (row: CashBookTransactionRow) => <div className="flex gap-2"><Button variant="secondary" size="sm" onClick={() => { setFormError(''); setEditing(row); }}>Edit</Button><Button variant="ghost" size="sm" onClick={() => setRemoving(row)}>Delete</Button></div> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Salaries" subtitle="Record salary payments. Each one also appears in the cash book as an expense." actions={<Button disabled={!companyId} onClick={() => { setFormError(''); setEditing('new'); }}><PlusIcon className="mr-2 h-5 w-5" />Add payment</Button>} />
      {error && <p role="alert" className="rounded-xl border border-ui-danger/40 bg-ui-danger/10 p-4 text-sm text-ui-danger">{error}</p>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <KPIStatCard label="Paid" value={money(total)} caption={month ? 'In the selected month' : 'All time'} icon={<BanknotesIcon className="h-6 w-6" />} iconTone="green" />
        <KPIStatCard label="Employees paid" value={String(new Set(shown.map(row => parse(row).employee.toLowerCase())).size)} caption={`${shown.length} payment${shown.length === 1 ? '' : 's'}`} icon={<UserGroupIcon className="h-6 w-6" />} />
      </div>
      <Card><CardBody>
        <div className="mb-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_220px_auto] sm:items-end">
          <Input label="Search" placeholder="Employee or note" value={search} onChange={event => setSearch(event.target.value)} />
          <Input label="Month" type="month" value={month} onChange={event => setMonth(event.target.value)} />
          <Button variant="secondary" onClick={() => setMonth('')}>All months</Button>
        </div>
        {rows === null ? <p className="py-10 text-center text-ui-textMuted">Loading salaries...</p> : shown.length ? <DataTable columns={columns} rows={shown} /> : <p className="py-10 text-center text-ui-textMuted">{rows.length ? 'No payments match this month or search.' : 'No salary payments yet. Press Add payment to record the first one.'}</p>}
      </CardBody></Card>
      <Modal open={editing !== null} onClose={() => { if (!saving) setEditing(null); }} title={editing === 'new' ? 'Add salary payment' : 'Edit salary payment'}>
        <form onSubmit={save} className="space-y-4">
          {formError && <p role="alert" className="rounded-lg bg-ui-danger/10 p-3 text-sm text-ui-danger">{formError}</p>}
          <Input label="Employee" name="employee" list="salary-employees" required maxLength={100} dir="auto" autoComplete="off" defaultValue={current.employee} />
          <datalist id="salary-employees">{names.map(name => <option key={name} value={name} />)}</datalist>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Amount (JOD)" name="amount" type="number" min={1} step={1} required defaultValue={current.amount} />
            <Input label="Paid on" name="date" type="date" required defaultValue={current.date} />
          </div>
          <Select label="Method" name="method" defaultValue={current.method || 'Cash'} options={Array.from(new Set([...METHODS, current.method].filter(Boolean))).map(value => ({ value, label: value }))} />
          <Input label="Note" name="note" maxLength={300} dir="auto" placeholder="For example: December salary" defaultValue={current.note} />
          <div className="flex justify-end gap-3"><Button type="button" variant="secondary" disabled={saving} onClick={() => setEditing(null)}>Cancel</Button><Button type="submit" isLoading={saving}>Save</Button></div>
        </form>
      </Modal>
      <Modal open={removing !== null} onClose={() => { if (!saving) setRemoving(null); }} title="Delete this payment?" description={removing ? `${parse(removing).employee}, ${money(removing.amount)}. It will also be removed from the cash book.` : undefined}>
        <div className="flex justify-end gap-3"><Button variant="secondary" disabled={saving} onClick={() => setRemoving(null)}>Keep</Button><Button variant="destructive" isLoading={saving} onClick={() => void remove()}>Delete</Button></div>
      </Modal>
    </div>
  );
}
