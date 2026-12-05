'use client';

import { type FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardBody,
  DataTable,
  Input,
  Select,
  KPIStatCard,
  Modal,
  PageHeader,
  Textarea,
} from '../_components/ui';
import {
  ArrowPathIcon,
  BanknotesIcon,
  CheckCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  FunnelIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  UserGroupIcon,
} from '@heroicons/react/24/outline';

type SalaryStatus = 'Draft' | 'Pending' | 'Approved' | 'Paid';
type PaymentMethod = 'Bank Transfer' | 'Cash' | 'Wallet';

type SalaryRow = {
  id: string;
  employeeName: string;
  email: string;
  employeeCode: string;
  position: string;
  department: string;
  month: string;
  periodLabel: string;
  gross: number;
  deductions: number;
  netSalary: number;
  status: SalaryStatus;
  paymentMethod: PaymentMethod;
  payDate?: string;
  notes?: string;
};

type SalaryFormState = {
  employeeName: string;
  email: string;
  employeeCode: string;
  position: string;
  department: string;
  month: string;
  gross: string;
  deductions: string;
  status: SalaryStatus;
  paymentMethod: PaymentMethod;
  payDate: string;
  notes: string;
};

const PAGE_SIZE = 4;
const FIREBASE_WEB_API_KEY = 'AIzaSyD9zXb_5drVmFPNPxqD14awK02DgspcWH8';
const CURRENT_MONTH = new Date().toISOString().slice(0, 7);

const DEFAULT_FORM: SalaryFormState = {
  employeeName: '',
  email: '',
  employeeCode: '',
  position: '',
  department: '',
  month: CURRENT_MONTH,
  gross: '0',
  deductions: '0',
  status: 'Draft',
  paymentMethod: 'Bank Transfer',
  payDate: '',
  notes: '',
};

function firebaseAuthUrl(path: string): string {
  const emulatorHost = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST;
  const origin = emulatorHost
    ? `http://${emulatorHost}`
    : 'https://identitytoolkit.googleapis.com';
  return `${origin}/v1/${path}?key=${FIREBASE_WEB_API_KEY}`;
}

async function loadSalaryRows(token: string): Promise<SalaryRow[]> {
  const response = await fetch('/api/portal/salaries', {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || 'Could not load salary records.');
  return Array.isArray(payload.rows) ? payload.rows as SalaryRow[] : [];
}

async function persistSalaryRow(token: string, row: SalaryRow): Promise<SalaryRow> {
  const response = await fetch('/api/portal/salaries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ row }),
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || 'Could not save salary record.');
  return payload.row as SalaryRow;
}

async function executeSalaryPayroll(token: string, input: {
  month: string;
  date: string;
  method: PaymentMethod;
  includeDraft: boolean;
}): Promise<number> {
  const response = await fetch('/api/portal/salaries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action: 'runPayroll', ...input }),
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || 'Could not execute payroll.');
  return Number(payload.updated) || 0;
}

function parseAmount(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(value);
}

function formatMonth(month: string): string {
  if (!month) return '-';
  const date = new Date(`${month}-01T00:00:00`);
  if (Number.isNaN(date.getTime())) return month;
  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

function statusTone(status: SalaryStatus): 'success' | 'warning' | 'neutral' | 'info' {
  if (status === 'Paid') return 'success';
  if (status === 'Pending') return 'warning';
  if (status === 'Approved') return 'info';
  return 'neutral';
}

export default function SalariesPage() {
  const [salaryRows, setSalaryRows] = useState<SalaryRow[]>([]);
  const [authToken, setAuthToken] = useState('');
  const [authReady, setAuthReady] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [dataError, setDataError] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SalaryStatus>('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [showEditor, setShowEditor] = useState(false);
  const [showRunPayroll, setShowRunPayroll] = useState(false);
  const [detailsRow, setDetailsRow] = useState<SalaryRow | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<SalaryFormState>(DEFAULT_FORM);
  const [formError, setFormError] = useState('');

  const [payrollMonth, setPayrollMonth] = useState(CURRENT_MONTH);
  const [payrollDate, setPayrollDate] = useState('');
  const [payrollMethod, setPayrollMethod] = useState<PaymentMethod>('Bank Transfer');
  const [includeDraft, setIncludeDraft] = useState(false);

  async function reloadRows(token: string) {
    if (!token) return;
    try {
      const rows = await loadSalaryRows(token);
      setSalaryRows(rows);
      setDataError('');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not load salary records.';
      if (message.toLowerCase().includes('session') || message.toLowerCase().includes('sign in')) {
        sessionStorage.removeItem('portalStaffIdToken');
        setAuthToken('');
      }
      setDataError(message);
    }
  }

  useEffect(() => {
    const savedToken = sessionStorage.getItem('portalStaffIdToken') || '';
    if (savedToken) {
      setAuthToken(savedToken);
      void reloadRows(savedToken);
    }
    setAuthReady(true);
    const refresh = () => {
      if (document.visibilityState === 'visible') void reloadRows(authToken);
    };
    window.addEventListener('focus', refresh);
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      window.removeEventListener('focus', refresh);
      window.clearInterval(timer);
    };
  }, [authToken]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      const response = await fetch(firebaseAuthUrl('accounts:signInWithPassword'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: authEmail.trim(), password: authPassword, returnSecureToken: true }),
      });
      const payload = await response.json();
      if (!response.ok || typeof payload.idToken !== 'string') {
        throw new Error('Email or password is incorrect.');
      }
      sessionStorage.setItem('portalStaffIdToken', payload.idToken);
      setAuthToken(payload.idToken);
      const rows = await loadSalaryRows(payload.idToken);
      setSalaryRows(rows);
      setDataError('');
      setAuthPassword('');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not verify staff access.';
      setAuthError(message.includes('Salary access') || message.includes('linked to a portal company')
        ? message
        : 'Email or password is incorrect, or this account is not authorized for payroll.');
      sessionStorage.removeItem('portalStaffIdToken');
      setAuthToken('');
    } finally {
      setAuthBusy(false);
    }
  }

  function signOut() {
    sessionStorage.removeItem('portalStaffIdToken');
    setAuthToken('');
    setSalaryRows([]);
  }

  const departments = useMemo(() => {
    return Array.from(new Set(salaryRows.map((row) => row.department))).sort((a, b) => a.localeCompare(b));
  }, [salaryRows]);

  const months = useMemo(() => {
    return Array.from(new Set(salaryRows.map((row) => row.month))).sort((a, b) => b.localeCompare(a));
  }, [salaryRows]);

  const filteredRows = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    return salaryRows.filter((row) => {
      const matchesSearch =
        !term ||
        row.employeeName.toLowerCase().includes(term) ||
        row.email.toLowerCase().includes(term) ||
        row.position.toLowerCase().includes(term);
      const matchesStatus = statusFilter === 'all' || row.status === statusFilter;
      const matchesDepartment = departmentFilter === 'all' || row.department === departmentFilter;
      const matchesMonth = monthFilter === 'all' || row.month === monthFilter;

      return matchesSearch && matchesStatus && matchesDepartment && matchesMonth;
    });
  }, [departmentFilter, monthFilter, salaryRows, searchTerm, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const pagedRows = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, page]);

  const kpiTotals = useMemo(() => {
    const net = filteredRows.reduce((total, row) => total + row.netSalary, 0);
    const pending = filteredRows
      .filter((row) => row.status === 'Pending' || row.status === 'Approved')
      .reduce((total, row) => total + row.netSalary, 0);
    const paidEmployees = filteredRows.filter((row) => row.status === 'Paid').length;
    const avgNet = filteredRows.length > 0 ? net / filteredRows.length : 0;

    return { net, pending, paidEmployees, avgNet };
  }, [filteredRows]);

  const paidProgress = useMemo(() => {
    if (filteredRows.length === 0) return 0;
    return Math.round((filteredRows.filter((row) => row.status === 'Paid').length / filteredRows.length) * 100);
  }, [filteredRows]);

  const payrollCandidates = useMemo(() => {
    return salaryRows.filter((row) => {
      if (row.month !== payrollMonth) return false;
      if (row.status === 'Paid') return false;
      if (!includeDraft && row.status === 'Draft') return false;
      return row.status === 'Pending' || row.status === 'Approved' || (includeDraft && row.status === 'Draft');
    });
  }, [includeDraft, payrollMonth, salaryRows]);

  const payrollTotal = useMemo(() => {
    return payrollCandidates.reduce((total, row) => total + row.netSalary, 0);
  }, [payrollCandidates]);

  function openCreateModal() {
    setEditingId(null);
    setForm({ ...DEFAULT_FORM, month: monthFilter === 'all' ? CURRENT_MONTH : monthFilter });
    setFormError('');
    setShowEditor(true);
  }

  function openEditModal(row: SalaryRow) {
    setEditingId(row.id);
    setForm({
      employeeName: row.employeeName,
      email: row.email,
      employeeCode: row.employeeCode,
      position: row.position,
      department: row.department,
      month: row.month,
      gross: String(row.gross),
      deductions: String(row.deductions),
      status: row.status,
      paymentMethod: row.paymentMethod,
      payDate: row.payDate || '',
      notes: row.notes || '',
    });
    setFormError('');
    setShowEditor(true);
  }

  function closeEditor() {
    setShowEditor(false);
    setEditingId(null);
    setForm(DEFAULT_FORM);
    setFormError('');
  }

  async function saveSalaryRow() {
    if (!form.employeeName.trim() || !form.department.trim() || !form.position.trim() || !form.month.trim()) {
      setFormError('Employee name, department, position, and month are required.');
      return;
    }

    const gross = parseAmount(form.gross);
    const deductions = parseAmount(form.deductions);
    const netSalary = gross - deductions;

    if (netSalary < 0) {
      setFormError('Net salary cannot be negative.');
      return;
    }

    const payload: SalaryRow = {
      id: editingId || `SAL-${Date.now()}`,
      employeeName: form.employeeName.trim(),
      email: form.email.trim() || `${form.employeeName.trim().toLowerCase().replace(/\s+/g, '.')}@infinity.com`,
      employeeCode: form.employeeCode.trim() || 'EMP-NEW',
      position: form.position.trim(),
      department: form.department.trim(),
      month: form.month,
      periodLabel: `${formatMonth(form.month)} payroll`,
      gross,
      deductions,
      netSalary,
      status: form.status,
      paymentMethod: form.paymentMethod,
      payDate: form.payDate || undefined,
      notes: form.notes.trim() || undefined,
    };

    if (!authToken) return;
    setSaving(true);
    setFormError('');
    setNotice('');
    try {
      const saved = await persistSalaryRow(authToken, payload);
      setSalaryRows((prev) => [saved, ...prev.filter((row) => row.id !== saved.id)]);
      setNotice('Salary record saved and shared with the portal app.');
      closeEditor();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not save salary record.');
    } finally {
      setSaving(false);
    }
  }

  async function runPayrollUi() {
    if (!payrollDate) return;
    if (!authToken) return;
    setSaving(true);
    setDataError('');
    setNotice('');
    try {
      const count = await executeSalaryPayroll(authToken, {
        month: payrollMonth, date: payrollDate, method: payrollMethod, includeDraft,
      });
      await reloadRows(authToken);
      setNotice(`Payroll updated ${count} record${count === 1 ? '' : 's'}.`);
      setShowRunPayroll(false);
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'Could not execute payroll.');
    } finally {
      setSaving(false);
    }
  }

  const columns = [
    {
      id: 'employee',
      header: 'Employee',
      render: (row: SalaryRow) => (
        <div className="flex min-w-[240px] items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#edf2ff] text-xs font-semibold text-[#294cce]">
            {getInitials(row.employeeName)}
          </div>
          <div>
            <p className="font-semibold text-ui-textPrimary">{row.employeeName}</p>
            <p className="text-xs text-ui-textMuted">{row.email}</p>
          </div>
        </div>
      ),
    },
    {
      id: 'department',
      header: 'Department',
      render: (row: SalaryRow) => <span className="text-sm text-ui-textPrimary">{row.department}</span>,
    },
    {
      id: 'period',
      header: 'Period',
      render: (row: SalaryRow) => <span className="text-sm text-ui-textPrimary">{row.periodLabel}</span>,
    },
    {
      id: 'gross',
      header: 'Gross',
      render: (row: SalaryRow) => <span className="font-medium text-ui-textPrimary">{formatCurrency(row.gross)}</span>,
    },
    {
      id: 'deductions',
      header: 'Deductions',
      render: (row: SalaryRow) => <span className="font-medium text-[#ef4444]">-{formatCurrency(row.deductions)}</span>,
    },
    {
      id: 'net',
      header: 'Net Salary',
      render: (row: SalaryRow) => <span className="font-semibold text-[#0f172a]">{formatCurrency(row.netSalary)}</span>,
    },
    {
      id: 'status',
      header: 'Status',
      render: (row: SalaryRow) => <Badge variant={statusTone(row.status)}>{row.status}</Badge>,
    },
  ];

  const startIndex = filteredRows.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(page * PAGE_SIZE, filteredRows.length);

  if (!authReady) return <div className="p-8 text-sm text-ui-textMuted">Checking payroll access…</div>;
  if (!authToken) return (
    <div className="mx-auto mt-10 max-w-md">
      <Card><CardBody className="space-y-5">
        <PageHeader title="Staff sign in" subtitle="Sign in with your portal staff account to access shared payroll records." />
        {authError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{authError}</p>}
        <form className="space-y-4" onSubmit={signIn}>
          <label className="block text-sm">Email<input className="mt-1 h-11 w-full rounded-xl border px-3" type="email" autoComplete="username" required value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} /></label>
          <label className="block text-sm">Password<input className="mt-1 h-11 w-full rounded-xl border px-3" type="password" autoComplete="current-password" required value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} /></label>
          <Button type="submit" disabled={authBusy}>{authBusy ? 'Signing in…' : 'Sign in'}</Button>
        </form>
      </CardBody></Card>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Salaries"
        subtitle="Manage and audit employee payroll for the current fiscal period."
        actions={
          <>
            <Button variant="secondary" onClick={() => setShowRunPayroll(true)} leadingIcon={<ArrowPathIcon className="h-4 w-4" />}>
              Run Payroll
            </Button>
            <Button onClick={openCreateModal} leadingIcon={<PlusIcon className="h-4 w-4" />}>
              Add Entry
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" className="text-sm text-ui-textMuted">{notice || (dataError ? <span className="text-red-700">{dataError}</span> : 'Shared payroll records')}</p>
        <Button variant="secondary" onClick={signOut}>Sign out</Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KPIStatCard
          label="Total Net"
          value={formatCurrency(kpiTotals.net)}
          caption="+4.2% vs last month"
          trend="up"
          icon={<BanknotesIcon className="h-4 w-4" />}
          iconTone="blue"
        />
        <KPIStatCard
          label="Pending"
          value={formatCurrency(kpiTotals.pending)}
          caption={`${filteredRows.filter((row) => row.status !== 'Paid').length} entries awaiting approval`}
          icon={<ClockIcon className="h-4 w-4" />}
          iconTone="amber"
        />
        <KPIStatCard
          label="Paid Employees"
          value={String(kpiTotals.paidEmployees)}
          caption={`${paidProgress}% completion rate`}
          icon={<CheckCircleIcon className="h-4 w-4" />}
          iconTone="green"
        />
        <KPIStatCard
          label="Avg Net"
          value={formatCurrency(kpiTotals.avgNet)}
          caption="Market Competitive Rate"
          icon={<UserGroupIcon className="h-4 w-4" />}
          iconTone="slate"
        />
      </div>

      <Card>
        <CardBody className="space-y-4">
          <div className="grid gap-2 lg:grid-cols-[2.4fr,0.9fr,0.9fr,1fr,44px]">
            <div className="relative">
              <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ui-textMuted" />
              <input
                placeholder="Search employees..."
                value={searchTerm}
                onChange={(event) => {
                  setSearchTerm(event.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-lg border border-ui-border bg-white pl-9 pr-3 text-sm text-ui-textPrimary placeholder:text-ui-textMuted focus:border-brand-primaryBlue/30 focus:outline-none"
              />
            </div>

            <select
              value={monthFilter}
              onChange={(event) => {
                setMonthFilter(event.target.value);
                setPage(1);
              }}
              className="h-10 rounded-lg border border-ui-border bg-white px-3 text-sm text-ui-textPrimary focus:border-brand-primaryBlue/30 focus:outline-none"
            >
              <option value="all">All Months</option>
              {months.map((month) => (
                <option key={month} value={month}>
                  {formatMonth(month)}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as 'all' | SalaryStatus);
                setPage(1);
              }}
              className="h-10 rounded-lg border border-ui-border bg-white px-3 text-sm text-ui-textPrimary focus:border-brand-primaryBlue/30 focus:outline-none"
            >
              <option value="all">All Status</option>
              <option value="Draft">Draft</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Paid">Paid</option>
            </select>

            <select
              value={departmentFilter}
              onChange={(event) => {
                setDepartmentFilter(event.target.value);
                setPage(1);
              }}
              className="h-10 rounded-lg border border-ui-border bg-white px-3 text-sm text-ui-textPrimary focus:border-brand-primaryBlue/30 focus:outline-none"
            >
              <option value="all">All Departments</option>
              {departments.map((department) => (
                <option key={department} value={department}>
                  {department}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="inline-flex h-10 w-11 items-center justify-center rounded-lg border border-ui-border bg-white text-ui-textMuted transition hover:bg-[#f8fafc]"
              aria-label="Advanced filters"
            >
              <FunnelIcon className="h-4 w-4" />
            </button>
          </div>

          <DataTable columns={columns} rows={pagedRows} onRowClick={(row) => setDetailsRow(row)} />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-ui-textMuted">
              Showing {startIndex} to {endIndex} of {filteredRows.length} entries
            </p>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page === 1}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-ui-border bg-white text-ui-textMuted disabled:opacity-40"
                aria-label="Previous page"
              >
                <ChevronLeftIcon className="h-4 w-4" />
              </button>

              {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
                <button
                  key={pageNumber}
                  type="button"
                  onClick={() => setPage(pageNumber)}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-md border text-xs font-semibold ${
                    page === pageNumber
                      ? 'border-[#0a1d45] bg-[#0b1f4f] text-white'
                      : 'border-ui-border bg-white text-ui-textPrimary'
                  }`}
                >
                  {pageNumber}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                disabled={page === totalPages}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-ui-border bg-white text-ui-textMuted disabled:opacity-40"
                aria-label="Next page"
              >
                <ChevronRightIcon className="h-4 w-4" />
              </button>
            </div>
          </div>
        </CardBody>
      </Card>

      <Modal
        open={showEditor}
        onClose={closeEditor}
        size="xl"
        title={editingId ? 'Edit Salary Entry' : 'Create Salary Entry'}
        description="Update payroll fields then save the salary record."
        footer={
          <>
            <Button variant="ghost" onClick={closeEditor}>
              Cancel
            </Button>
            <Button onClick={saveSalaryRow} disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Entry'}</Button>
          </>
        }
      >
        <div className="space-y-5">
          {formError ? (
            <div className="rounded-lg border border-ui-danger/30 bg-red-50 px-3 py-2 text-sm text-ui-danger">{formError}</div>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2">
            <Input
              label="Employee Name"
              value={form.employeeName}
              onChange={(event) => setForm((current) => ({ ...current, employeeName: event.target.value }))}
              required
            />
            <Input
              label="Email"
              type="email"
              value={form.email}
              onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
            />
            <Input
              label="Employee Code"
              value={form.employeeCode}
              onChange={(event) => setForm((current) => ({ ...current, employeeCode: event.target.value }))}
            />
            <Input
              label="Position"
              value={form.position}
              onChange={(event) => setForm((current) => ({ ...current, position: event.target.value }))}
              required
            />
            <Input
              label="Department"
              value={form.department}
              onChange={(event) => setForm((current) => ({ ...current, department: event.target.value }))}
              required
            />
            <Input
              label="Month"
              type="month"
              value={form.month}
              onChange={(event) => setForm((current) => ({ ...current, month: event.target.value }))}
              required
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Input
              label="Gross"
              type="number"
              min="0"
              step="0.01"
              value={form.gross}
              onChange={(event) => setForm((current) => ({ ...current, gross: event.target.value }))}
            />
            <Input
              label="Deductions"
              type="number"
              min="0"
              step="0.01"
              value={form.deductions}
              onChange={(event) => setForm((current) => ({ ...current, deductions: event.target.value }))}
            />
            <Select
              label="Status"
              value={form.status}
              onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as SalaryStatus }))}
            >
              <option value="Draft">Draft</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Paid">Paid</option>
            </Select>
            <Select
              label="Payment Method"
              value={form.paymentMethod}
              onChange={(event) => setForm((current) => ({ ...current, paymentMethod: event.target.value as PaymentMethod }))}
            >
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Cash">Cash</option>
              <option value="Wallet">Wallet</option>
            </Select>
          </div>

          <Input
            label="Payment Date"
            type="date"
            value={form.payDate}
            onChange={(event) => setForm((current) => ({ ...current, payDate: event.target.value }))}
          />

          <Textarea
            label="Notes"
            rows={3}
            value={form.notes}
            onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
          />

          <div className="rounded-lg border border-ui-border bg-ui-softBg px-4 py-3 text-sm text-ui-textPrimary">
            Net Salary Preview:{' '}
            <span className="font-semibold">{formatCurrency(parseAmount(form.gross) - parseAmount(form.deductions))}</span>
          </div>
        </div>
      </Modal>

      <Modal
        open={showRunPayroll}
        onClose={() => setShowRunPayroll(false)}
        size="lg"
        title="Run Payroll"
        description="Mark approved/pending records as paid for the selected period."
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowRunPayroll(false)}>
              Cancel
            </Button>
            <Button onClick={runPayrollUi} disabled={!payrollDate || payrollCandidates.length === 0}>
              Execute Payroll
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <Select label="Payroll Month" value={payrollMonth} onChange={(event) => setPayrollMonth(event.target.value)}>
              {months.map((month) => (
                <option key={month} value={month}>
                  {formatMonth(month)}
                </option>
              ))}
            </Select>
            <Input
              label="Payment Date"
              type="date"
              value={payrollDate}
              onChange={(event) => setPayrollDate(event.target.value)}
            />
            <Select
              label="Payment Method"
              value={payrollMethod}
              onChange={(event) => setPayrollMethod(event.target.value as PaymentMethod)}
            >
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Cash">Cash</option>
              <option value="Wallet">Wallet</option>
            </Select>
            <label className="mt-7 inline-flex items-center gap-2 text-sm text-ui-textPrimary">
              <input
                type="checkbox"
                checked={includeDraft}
                onChange={(event) => setIncludeDraft(event.target.checked)}
                className="h-4 w-4 rounded border-ui-border text-brand-primaryBlue focus:ring-brand-primaryBlue/20"
              />
              Include draft salary entries
            </label>
          </div>

          <div className="rounded-lg border border-ui-border bg-ui-softBg p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-ui-textPrimary">Payroll Preview</p>
              <p className="text-sm font-semibold text-ui-textPrimary">{formatCurrency(payrollTotal)}</p>
            </div>
            <p className="mt-1 text-xs text-ui-textMuted">{payrollCandidates.length} records will be marked as paid.</p>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!detailsRow}
        onClose={() => setDetailsRow(null)}
        size="lg"
        title="Salary Details"
        description={detailsRow ? `${detailsRow.employeeName} - ${formatMonth(detailsRow.month)}` : 'Salary details'}
        footer={
          detailsRow ? (
            <>
              <Button variant="ghost" onClick={() => setDetailsRow(null)}>
                Close
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  openEditModal(detailsRow);
                  setDetailsRow(null);
                }}
              >
                Edit Salary
              </Button>
            </>
          ) : null
        }
      >
        {detailsRow ? (
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-ui-border bg-ui-softBg p-3">
                <p className="text-xs uppercase tracking-[0.1em] text-ui-textMuted">Employee</p>
                <p className="mt-1 font-semibold text-ui-textPrimary">{detailsRow.employeeName}</p>
                <p className="text-xs text-ui-textMuted">{detailsRow.email}</p>
                <p className="text-xs text-ui-textMuted">{detailsRow.employeeCode} - {detailsRow.position}</p>
              </div>
              <div className="rounded-lg border border-ui-border bg-ui-softBg p-3">
                <p className="text-xs uppercase tracking-[0.1em] text-ui-textMuted">Payment</p>
                <div className="mt-1">
                  <Badge variant={statusTone(detailsRow.status)}>{detailsRow.status}</Badge>
                </div>
                <p className="mt-2 text-xs text-ui-textMuted">Method: {detailsRow.paymentMethod}</p>
                <p className="text-xs text-ui-textMuted">Date: {detailsRow.payDate || 'Not paid yet'}</p>
              </div>
            </div>

            <div className="rounded-lg border border-ui-border">
              <div className="border-b border-ui-border bg-ui-softBg px-3 py-2 text-sm font-semibold text-ui-textPrimary">Breakdown</div>
              <div className="space-y-2 px-3 py-3">
                <div className="flex items-center justify-between">
                  <span className="text-ui-textMuted">Gross</span>
                  <span className="font-medium text-ui-textPrimary">{formatCurrency(detailsRow.gross)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ui-textMuted">Deductions</span>
                  <span className="font-medium text-[#ef4444]">-{formatCurrency(detailsRow.deductions)}</span>
                </div>
                <div className="flex items-center justify-between border-t border-ui-border pt-2">
                  <span className="font-semibold text-ui-textPrimary">Net Salary</span>
                  <span className="font-semibold text-ui-textPrimary">{formatCurrency(detailsRow.netSalary)}</span>
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs uppercase tracking-[0.1em] text-ui-textMuted">Notes</p>
              <p className="mt-1 text-ui-textPrimary">{detailsRow.notes || 'No notes added.'}</p>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
