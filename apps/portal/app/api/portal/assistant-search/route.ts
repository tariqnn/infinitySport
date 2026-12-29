import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '../../../../lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get('q') || '').trim();
  if (query.length < 2 || query.length > 100) return NextResponse.json({ error: 'Enter a name with 2 to 100 characters.' }, { status: 400 });
  try {
    const rows = await prisma.packageRegistration.findMany({
      where: { customerName: { contains: query, mode: 'insensitive' } },
      select: { id: true, customerName: true, packageName: true, status: true, isFrozen: true },
      orderBy: { updatedAt: 'desc' }, take: 10,
    });
    return NextResponse.json({ registrations: rows }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[assistant-search] unavailable', error);
    return NextResponse.json({ error: 'Search is unavailable.' }, { status: 503 });
  }
}
