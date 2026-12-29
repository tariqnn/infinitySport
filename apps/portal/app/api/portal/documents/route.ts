import { NextRequest, NextResponse } from 'next/server';
import { PORTAL_SESSION_COOKIE, readPortalSession } from '../../../../lib/authSession';
import { prisma } from '../../../../lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export type PortalDocumentRow = { id: string; kind: 'invoice' | 'receipt' | 'booking-receipt'; number: string; bookingId?: string; date: string; customer: string; description: string; amount: number; paid: number; status: string };

type PaymentRow = { id: string; bookingId: string; amount: number; status: string; createdAt: Date; customerName: string | null; customerPhone: string | null; facilityArea: string | null };

/** Every invoice and receipt in one list, newest first, so a lost one can be found again. */
export async function GET(request: NextRequest) {
  if (!(await readPortalSession(request.cookies.get(PORTAL_SESSION_COOKIE)?.value))) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
  const [invoices, hasPayments] = await Promise.all([
    prisma.invoice.findMany({ orderBy: { issuedAt: 'desc' }, take: 5000, include: { member: { select: { firstName: true, lastName: true } } } }),
    prisma.$queryRawUnsafe<Array<{ found: boolean }>>(`SELECT to_regclass('"BookingPayment"') IS NOT NULL AS found`),
  ]);
  const payments = hasPayments[0]?.found ? await prisma.$queryRawUnsafe<PaymentRow[]>(`
    SELECT p."id", p."bookingId", p."amount"::float8 AS "amount", p."status"::text AS "status", p."createdAt", b."customerName", b."customerPhone", b."facilityArea"
    FROM "BookingPayment" p JOIN "Booking" b ON b."id" = p."bookingId"
    WHERE p."status"::text IN ('PAID', 'REFUNDED') ORDER BY p."createdAt" DESC LIMIT 5000`) : [];
  const rows: PortalDocumentRow[] = [
    ...invoices.map((invoice): PortalDocumentRow => {
      // The description column holds the text together with a few details, or just text on older invoices.
      let details: { descriptionText?: string; invoiceSource?: string } = { descriptionText: invoice.description || '' };
      try { const parsed = JSON.parse(invoice.description || ''); if (parsed && typeof parsed === 'object') details = parsed; } catch { /* plain text */ }
      const receipt = details.invoiceSource === 'RECEIPT';
      return {
        id: invoice.id, kind: receipt ? 'receipt' : 'invoice', number: (receipt ? invoice.number?.replace(/^INV-/, 'RCT-') : invoice.number) || '', date: invoice.issuedAt.toISOString(),
        customer: invoice.clientName || [invoice.member?.firstName, invoice.member?.lastName].filter(Boolean).join(' '), description: details.descriptionText || '',
        amount: Number(invoice.amount || 0), paid: Number(invoice.amountPaid || 0), status: invoice.status,
      };
    }),
    ...payments.map((payment): PortalDocumentRow => ({
      id: payment.id, kind: 'booking-receipt', bookingId: payment.bookingId, number: '', date: new Date(payment.createdAt).toISOString(), customer: payment.customerName || payment.customerPhone || '',
      description: `${payment.facilityArea || 'Court'} booking`, amount: Math.abs(Number(payment.amount)), paid: Math.abs(Number(payment.amount)), status: payment.status,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  return NextResponse.json({ rows }, { headers: { 'Cache-Control': 'no-store' } });
}
