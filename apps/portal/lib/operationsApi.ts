import { NextRequest, NextResponse } from 'next/server';
import { prisma } from './db';

/** Members, classes, stock, tasks, settings, budgets and petty cash. */
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
class InputError extends Error {}

type Body = Record<string, any>;
type Field = { type: 'text' | 'int' | 'date' | 'enum' | 'link'; label: string; required?: boolean; max?: number; min?: number; values?: string[]; relation?: string };
type Resource = { model: string; fields: Record<string, Field>; orderBy?: any; include?: any; patch?: boolean };

const text = (label: string, required = false, max = 500): Field => ({ type: 'text', label, required, max });
const int = (label: string, min = 0, required = true): Field => ({ type: 'int', label, min, required });
const date = (label: string, required = false): Field => ({ type: 'date', label, required });
const pick = (label: string, values: string[], required = false): Field => ({ type: 'enum', label, values, required });
const link = (label: string, relation: string, required = false): Field => ({ type: 'link', label, relation, required });

const RESOURCES: Record<string, Resource> = {
  members: {
    model: 'member', patch: true,
    fields: { firstName: text('First name', true, 80), lastName: text('Last name', true, 80), email: text('Email', false, 200), phone: text('Phone', false, 40), dateOfBirth: date('Date of birth'), status: pick('Status', ['ACTIVE', 'INACTIVE', 'FROZEN', 'EXPIRED']), guardianName: text('Guardian name', false, 120), guardianPhone: text('Guardian phone', false, 40), notes: text('Notes', false, 2000) },
  },
  classes: {
    model: 'class', patch: true,
    fields: { name: text('Class name', true, 120), description: text('Description', false, 2000), coachId: link('Coach', 'coach'), startTime: date('Start time', true), endTime: date('End time', true), capacity: int('Capacity', 1), status: pick('Status', ['SCHEDULED', 'COMPLETED', 'CANCELLED']) },
  },
  inventory: {
    model: 'inventoryItem', patch: true,
    fields: { name: text('Item name', true, 120), category: text('Category', false, 80), location: text('Location', false, 120), quantity: int('Quantity'), status: pick('Status', ['AVAILABLE', 'LOW', 'OUT_OF_STOCK', 'RETIRED']), notes: text('Notes', false, 2000) },
  },
  'staff-tasks': {
    model: 'staffTask', patch: true,
    fields: { title: text('Title', true, 200), description: text('Description', false, 2000), assignedTo: text('Assigned to', false, 120), dueDate: date('Due date'), status: pick('Status', ['OPEN', 'IN_PROGRESS', 'DONE']) },
  },
  'budget-categories': {
    model: 'budgetCategory', orderBy: [{ order: 'asc' }, { name: 'asc' }],
    fields: { name: text('Name', true, 120), description: text('Description', false, 500), order: int('Order', 0, false) },
  },
  'budget-entries': {
    model: 'budgetEntry', orderBy: { periodStart: 'desc' }, include: { category: true },
    fields: { categoryId: link('Category', 'category', true), periodStart: date('Start date', true), periodEnd: date('End date', true), plannedAmount: int('Planned amount'), actualAmount: int('Actual amount', 0, false), notes: text('Notes', false, 1000) },
  },
  'cash-flow': {
    model: 'cashFlowEntry', orderBy: { date: 'desc' }, include: { relatedInvoice: true },
    fields: { date: date('Date', true), type: pick('Type', ['INFLOW', 'OUTFLOW'], true), category: text('Category', false, 120), amount: int('Amount', 1), relatedInvoiceId: link('Invoice', 'relatedInvoice'), description: text('Description', false, 1000) },
  },
  'petty-cash': {
    model: 'pettyCashTransaction', orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    fields: { date: date('Date', true), item: text('Item', true, 200), staff: text('Staff', false, 120), amount: int('Amount', 1), type: pick('Type', ['ISSUE', 'REPLENISH'], true), reference: text('Reference', false, 120), description: text('Description', false, 1000) },
  },
};

const LINK_MODEL: Record<string, string> = { coach: 'coach', category: 'budgetCategory', relatedInvoice: 'invoice' };
const connectId = (value: any): string | null => typeof value === 'string' ? value : typeof value?.connect?.id === 'string' ? value.connect.id : null;

/** Only listed fields are read, so a request can never set an id, company or timestamp. */
async function readFields(resource: Resource, body: Body, companyId: string, partial: boolean) {
  const data: Body = {};
  for (const [name, field] of Object.entries(resource.fields)) {
    const raw = field.type === 'link' ? connectId(body[name]) ?? connectId(body[field.relation!]) ?? (body[name] === null ? null : undefined) : body[name];
    const empty = raw === undefined || raw === null || (typeof raw === 'string' && !raw.trim());
    if (empty) {
      if (field.required && (!partial || name in body)) throw new InputError(`${field.label} is required.`);
      // On an edit, a cleared optional box must clear the saved value.
      if (partial && name in body && ['text', 'date', 'link'].includes(field.type)) data[name] = null;
      continue;
    }
    if (field.type === 'text') {
      const value = String(raw).trim();
      if (value.length > field.max!) throw new InputError(`${field.label} is too long.`);
      data[name] = value;
    } else if (field.type === 'int') {
      const value = Number(raw);
      if (!Number.isInteger(value) || value < field.min! || value > 100_000_000) throw new InputError(`${field.label} must be a whole number of at least ${field.min}.`);
      data[name] = value;
    } else if (field.type === 'date') {
      const value = new Date(String(raw));
      if (Number.isNaN(value.getTime())) throw new InputError(`${field.label} is not a valid date.`);
      data[name] = value;
    } else if (field.type === 'enum') {
      if (!field.values!.includes(String(raw))) throw new InputError(`${field.label} is not valid.`);
      data[name] = String(raw);
    } else {
      const found = await (prisma as any)[LINK_MODEL[field.relation!]].findFirst({ where: { id: String(raw), companyId }, select: { id: true } });
      if (!found) throw new InputError(`${field.label} was not found.`);
      data[name] = found.id;
    }
  }
  return data;
}

function checkPeriod(start: Date | undefined, end: Date | undefined, message: string) {
  if (start && end && end <= start) throw new InputError(message);
}

async function settings(request: NextRequest, method: string, id: string | undefined, body: Body) {
  const companyId = id || connectId(body.companyId) || connectId(body.company);
  if (!companyId) throw new InputError('Company is required.');
  if (method === 'GET') return NextResponse.json(await prisma.companySettings.findUnique({ where: { companyId } }));
  const data: Body = {};
  if (body.timezone !== undefined) {
    const timezone = String(body.timezone).trim();
    try { new Intl.DateTimeFormat('en', { timeZone: timezone }); } catch { throw new InputError('Timezone is not valid. Use Asia/Amman.'); }
    data.timezone = timezone;
  }
  if (body.bookingWindowDays !== undefined) {
    const days = Number(body.bookingWindowDays);
    if (!Number.isInteger(days) || days < 1 || days > 365) throw new InputError('Booking window must be between 1 and 365 days.');
    data.bookingWindowDays = days;
  }
  if (body.notifyEmail !== undefined) {
    const email = String(body.notifyEmail ?? '').trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InputError('Notification email is not valid.');
    data.notifyEmail = email || null;
  }
  if (!await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } })) return fail('Company not found.', 404);
  return NextResponse.json(await prisma.companySettings.upsert({ where: { companyId }, update: data, create: { ...data, companyId } }));
}

async function enrollments(request: NextRequest, method: string, id: string | undefined, body: Body) {
  if (method === 'GET') {
    const classId = request.nextUrl.searchParams.get('classId') || undefined;
    const memberId = request.nextUrl.searchParams.get('memberId') || undefined;
    return NextResponse.json(await prisma.classEnrollment.findMany({ where: { classId, memberId }, include: { member: true, class: true }, orderBy: { createdAt: 'asc' } }));
  }
  if (method === 'DELETE' && id) { await prisma.classEnrollment.delete({ where: { id } }); return NextResponse.json({ success: true }); }
  if (method !== 'POST') return null;
  const classId = connectId(body.class) || connectId(body.classId); const memberId = connectId(body.member) || connectId(body.memberId);
  if (!classId || !memberId) throw new InputError('Choose a class and a member.');
  return prisma.$transaction(async tx => {
    // Lock the class row so two people cannot take the last place together.
    await tx.$queryRaw`SELECT "id" FROM "Class" WHERE "id" = ${classId} FOR UPDATE`;
    const [item, member] = await Promise.all([
      tx.class.findUnique({ where: { id: classId }, include: { _count: { select: { enrollments: true } } } }),
      tx.member.findUnique({ where: { id: memberId } }),
    ]);
    if (!item || !member || item.companyId !== member.companyId) throw new InputError('Class or member was not found.');
    if (item._count.enrollments >= item.capacity) return fail('This class is full.', 409);
    return NextResponse.json(await tx.classEnrollment.create({ data: { classId, memberId }, include: { member: true } }));
  });
}

/** Returns null when the path is not one of these resources. */
export async function handleOperations(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', request: NextRequest, slug: string[]): Promise<NextResponse | null> {
  const [name, id, extra] = slug;
  if (extra || (name !== 'settings' && name !== 'enrollments' && !Object.hasOwn(RESOURCES, name))) return null;
  try {
    const parsed = method === 'POST' || method === 'PATCH' ? await request.json().catch(() => null) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new InputError('The request was not valid.');
    const body = parsed as Body;
    if (name === 'settings') return method === 'DELETE' ? null : await settings(request, method, id, body);
    if (name === 'enrollments') return await enrollments(request, method, id, body);

    const resource = RESOURCES[name]; const table = (prisma as any)[resource.model];
    if (method === 'GET' && !id) {
      const companyId = request.nextUrl.searchParams.get('companyId') || undefined;
      const query = request.nextUrl.searchParams; const where: Body = { companyId };
      if (name === 'budget-entries' && query.get('categoryId')) where.categoryId = query.get('categoryId');
      return NextResponse.json(await table.findMany({ where, orderBy: resource.orderBy, include: resource.include }));
    }
    if (method === 'POST' && !id) {
      const companyId = connectId(body.company) || connectId(body.companyId);
      if (!companyId || !await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } })) throw new InputError('Company was not found.');
      const data = await readFields(resource, body, companyId, false);
      if (name === 'classes') checkPeriod(data.startTime, data.endTime, 'The end time must be after the start time.');
      if (name === 'budget-entries') checkPeriod(data.periodStart, data.periodEnd, 'The end date must be after the start date.');
      if (name === 'petty-cash') {
        return await prisma.$transaction(async tx => {
          await tx.$queryRaw`SELECT "id" FROM "Company" WHERE "id" = ${companyId} FOR UPDATE`;
          const totals = await tx.pettyCashTransaction.groupBy({ by: ['type'], where: { companyId }, _sum: { amount: true } });
          const sum = (type: string) => totals.find(row => row.type === type)?._sum.amount ?? 0;
          const balance = sum('REPLENISH') - sum('ISSUE'); const balanceAfter = data.type === 'ISSUE' ? balance - data.amount : balance + data.amount;
          if (balanceAfter < 0) return fail(`Only JOD ${balance} is left in petty cash. Add money to it first.`, 409);
          return NextResponse.json(await tx.pettyCashTransaction.create({ data: { ...data, companyId, balanceAfter } as any }));
        });
      }
      return NextResponse.json(await table.create({ data: { ...data, companyId }, include: resource.include }));
    }
    if (method === 'PATCH' && id && resource.patch) {
      const current = await table.findUnique({ where: { id } });
      if (!current) return fail('This record was not found.', 404);
      const data = await readFields(resource, body, current.companyId, true);
      if (name === 'classes') checkPeriod(data.startTime ?? current.startTime, data.endTime ?? current.endTime, 'The end time must be after the start time.');
      return NextResponse.json(await table.update({ where: { id }, data }));
    }
    return null;
  } catch (error: any) {
    if (error instanceof InputError) return fail(error.message);
    if (error?.code === 'P2002') return fail('This is already saved.', 409);
    if (error?.code === 'P2025') return fail('This record was not found.', 404);
    console.error(`[operations-api][${method}] ${name}`, error);
    return fail('This could not be completed. Please try again.', 500);
  }
}
