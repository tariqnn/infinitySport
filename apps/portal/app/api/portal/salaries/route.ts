import { NextRequest, NextResponse } from 'next/server';
import { getFirebaseAuth, getFirestore } from '../../../../lib/firebase-admin';
import { getLocalPortalStaffContext } from '../../../../lib/localPortalAccess';

export const dynamic = 'force-dynamic';

const STATUSES = new Set(['Draft', 'Pending', 'Approved', 'Paid']);
const METHODS = new Set(['Bank Transfer', 'Cash', 'Wallet']);

type SalaryInput = {
  id?: unknown;
  employeeName?: unknown;
  email?: unknown;
  employeeCode?: unknown;
  position?: unknown;
  department?: unknown;
  month?: unknown;
  gross?: unknown;
  deductions?: unknown;
  status?: unknown;
  paymentMethod?: unknown;
  payDate?: unknown;
  notes?: unknown;
};

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function amount(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

async function staffContext(request: NextRequest) {
  const localContext = getLocalPortalStaffContext();
  if (localContext) return localContext;
  const authorization = request.headers.get('authorization') || '';
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return { error: 'Sign in with a staff account.', status: 401 as const };

  let uid: string;
  try {
    uid = (await getFirebaseAuth().verifyIdToken(match[1])).uid;
  } catch {
    return { error: 'Your staff session expired. Sign in again.', status: 401 as const };
  }

  const firestore = getFirestore();
  const [userSnapshot, companySnapshot] = await Promise.all([
    firestore.collection('users').doc(uid).get(),
    firestore.collection('portalStaffCompanies').doc(uid).get(),
  ]);
  const role = text(userSnapshot.data()?.role).toLowerCase();
  if (!userSnapshot.exists || !['admin', 'staff'].includes(role)) {
    return { error: 'Salary access is limited to portal administrators and staff.', status: 403 as const };
  }
  const companyId = text(userSnapshot.data()?.companyId) || text(companySnapshot.data()?.companyId);
  if (!companyId) return { error: 'This staff account is not linked to a portal company.', status: 403 as const };
  return { uid, companyId, firestore };
}

function serialize(data: FirebaseFirestore.DocumentData, id: string): Record<string, unknown> {
  const iso = (value: unknown) =>
    value && typeof value === 'object' && 'toDate' in value
      ? (value as { toDate: () => Date }).toDate().toISOString()
      : value;
  return {
    ...data,
    id,
    createdAt: iso(data.createdAt),
    updatedAt: iso(data.updatedAt),
  };
}

function parseSalary(input: SalaryInput) {
  const employeeName = text(input.employeeName);
  const department = text(input.department);
  const position = text(input.position);
  const month = text(input.month);
  const gross = amount(input.gross);
  const deductions = amount(input.deductions);
  const status = text(input.status);
  const paymentMethod = text(input.paymentMethod);
  if (!employeeName || !department || !position || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return { error: 'Employee name, department, position, and a valid payroll month are required.' };
  }
  if (gross === null || deductions === null || deductions > gross) {
    return { error: 'Salary amounts must be non-negative and deductions cannot exceed gross pay.' };
  }
  if (!STATUSES.has(status) || !METHODS.has(paymentMethod)) {
    return { error: 'Choose a valid salary status and payment method.' };
  }
  const payDate = text(input.payDate);
  if (payDate && !/^\d{4}-\d{2}-\d{2}$/.test(payDate)) {
    return { error: 'Payment date must use YYYY-MM-DD.' };
  }
  return {
    value: {
      employeeName,
      email: text(input.email),
      employeeCode: text(input.employeeCode),
      position,
      department,
      month,
      periodLabel: new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }) + ' payroll',
      gross,
      deductions,
      netSalary: gross - deductions,
      status,
      paymentMethod,
      payDate: payDate || null,
      notes: text(input.notes),
    },
  };
}

export async function GET(request: NextRequest) {
  const context = await staffContext(request);
  if ('error' in context) return NextResponse.json({ error: context.error }, { status: context.status });
  try {
    const snapshot = await context.firestore.collection('portalSalaries')
      .where('companyId', '==', context.companyId).get();
    const rows = snapshot.docs.map((doc) => serialize(doc.data(), doc.id))
      .sort((a, b) => String(b['month']).localeCompare(String(a['month'])) || String(a['employeeName']).localeCompare(String(b['employeeName'])));
    return NextResponse.json({ rows });
  } catch {
    return NextResponse.json({ error: 'Could not load salary records.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const context = await staffContext(request);
  if ('error' in context) return NextResponse.json({ error: context.error }, { status: context.status });
  try {
    const body = await request.json() as { action?: unknown; row?: SalaryInput; month?: unknown; date?: unknown; method?: unknown; includeDraft?: unknown };
    if (body.action === 'runPayroll') {
      const month = text(body.month);
      const payDate = text(body.date);
      const method = text(body.method);
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !/^\d{4}-\d{2}-\d{2}$/.test(payDate) || !METHODS.has(method)) {
        return NextResponse.json({ error: 'Provide a valid payroll month, payment date, and payment method.' }, { status: 400 });
      }
      const snapshot = await context.firestore.collection('portalSalaries')
        .where('companyId', '==', context.companyId).get();
      const candidates = snapshot.docs.filter((doc) => {
        const row = doc.data();
        return row.month === month && row.status !== 'Paid' && (row.status !== 'Draft' || body.includeDraft === true);
      });
      for (let offset = 0; offset < candidates.length; offset += 400) {
        const batch = context.firestore.batch();
        for (const doc of candidates.slice(offset, offset + 400)) {
          const row = doc.data();
          batch.update(doc.ref, {
            status: 'Paid',
            payDate,
            paymentMethod: method,
            notes: text(row.notes) || 'Payroll executed from salaries module.',
            updatedBy: context.uid,
            updatedAt: new Date(),
          });
        }
        await batch.commit();
      }
      return NextResponse.json({ updated: candidates.length });
    }

    const parsed = parseSalary(body.row ?? {});
    if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const requestedId = text(body.row?.id);
    const collection = context.firestore.collection('portalSalaries');
    const ref = requestedId ? collection.doc(requestedId) : collection.doc();
    const existing = await ref.get();
    if (existing.exists && existing.data()?.companyId !== context.companyId) {
      return NextResponse.json({ error: 'Salary record was not found.' }, { status: 404 });
    }
    const now = new Date();
    await ref.set({
      ...parsed.value,
      id: ref.id,
      companyId: context.companyId,
      ...(existing.exists ? {} : { createdBy: context.uid, createdAt: now }),
      updatedBy: context.uid,
      updatedAt: now,
    }, { merge: true });
    const saved = await ref.get();
    return NextResponse.json({ row: serialize(saved.data() ?? {}, ref.id) });
  } catch {
    return NextResponse.json({ error: 'Could not save salary record.' }, { status: 500 });
  }
}
