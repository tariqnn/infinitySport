import { NextResponse } from 'next/server';
import { prisma } from '../../../../lib/db';
import { addDaysToDateKey, formatAmmanDateKey, parseAmmanDayStart } from '../../../../../../lib/ammanTime';

const CAMP_PACKAGES = new Set(['basketball summer camp', 'volleyball summer camp', 'warriors assistant coach 1-week summer camp']);
const whenInAmman = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Amman', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const today = formatAmmanDateKey(new Date());
    const from = parseAmmanDayStart(today);
    const until = parseAmmanDayStart(addDaysToDateKey(today, 1));
    const afterTomorrow = parseAmmanDayStart(addDaysToDateKey(today, 2));
    if (!from || !until || !afterTomorrow) throw new Error('Could not resolve today in Amman.');
    const [registrations, packages, bookingsToday, bookingsTomorrow, upcoming, openTasks, invoices] = await Promise.all([
      prisma.packageRegistration.count(),
      prisma.packageRegistration.groupBy({ by: ['packageName'], where: { status: 'ACTIVE', isFrozen: false }, _count: { _all: true } }),
      prisma.booking.count({ where: { startTime: { gte: from, lt: until }, status: { not: 'CANCELLED' } } }),
      prisma.booking.count({ where: { startTime: { gte: until, lt: afterTomorrow }, status: { not: 'CANCELLED' } } }),
      prisma.booking.findMany({ where: { startTime: { gte: new Date() }, status: { not: 'CANCELLED' } }, orderBy: { startTime: 'asc' }, take: 5, select: { startTime: true, facilityArea: true, customerName: true } }),
      prisma.staffTask.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
      prisma.invoice.findMany({ where: { status: { in: ['DRAFT', 'SENT', 'OVERDUE'] } }, select: { amount: true, amountPaid: true } }),
    ]);
    const activeRegistrations = packages.reduce((sum, item) => sum + item._count._all, 0);
    const campRegistrations = packages.filter(item => CAMP_PACKAGES.has(item.packageName.trim().toLowerCase())).reduce((sum, item) => sum + item._count._all, 0);
    const topPackages = packages.map(item => ({ name: item.packageName, count: item._count._all })).sort((a, b) => b.count - a.count).slice(0, 5);
    const nextBookings = upcoming.map(item => ({ when: whenInAmman.format(item.startTime), court: item.facilityArea || 'Court', customer: item.customerName || 'No name' }));
    const outstandingAmount = invoices.reduce((sum, invoice) => sum + Math.max(0, invoice.amount - invoice.amountPaid), 0);
    return NextResponse.json({ registrations, activeRegistrations, regularRegistrations: activeRegistrations - campRegistrations, campRegistrations, topPackages, bookingsToday, bookingsTomorrow, nextBookings, openTasks, outstandingInvoices: invoices.length, outstandingAmount }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[assistant-context] unavailable', error);
    return NextResponse.json({ error: 'Portal data is unavailable.' }, { status: 503 });
  }
}
