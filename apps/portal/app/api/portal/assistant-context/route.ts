import { NextResponse } from 'next/server';
import { prisma } from '../../../../lib/db';
import { addDaysToDateKey, formatAmmanDateKey, parseAmmanDayStart } from '../../../../../../lib/ammanTime';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const today = formatAmmanDateKey(new Date());
    const from = parseAmmanDayStart(today);
    const until = parseAmmanDayStart(addDaysToDateKey(today, 1));
    if (!from || !until) throw new Error('Could not resolve today in Amman.');
    const [registrations, activeRegistrations, bookingsToday, invoices] = await Promise.all([
      prisma.packageRegistration.count(),
      prisma.packageRegistration.count({ where: { status: 'ACTIVE', isFrozen: false } }),
      prisma.booking.count({ where: { startTime: { gte: from, lt: until }, status: { not: 'CANCELLED' } } }),
      prisma.invoice.findMany({ where: { status: { in: ['DRAFT', 'SENT', 'OVERDUE'] } }, select: { amount: true, amountPaid: true } }),
    ]);
    const outstandingAmount = invoices.reduce((sum, invoice) => sum + Math.max(0, invoice.amount - invoice.amountPaid), 0);
    return NextResponse.json({ registrations, activeRegistrations, bookingsToday, outstandingInvoices: invoices.length, outstandingAmount }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[assistant-context] unavailable', error);
    return NextResponse.json({ error: 'Portal data is unavailable.' }, { status: 503 });
  }
}
