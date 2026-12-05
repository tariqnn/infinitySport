import { NextResponse } from 'next/server';
import { fetchPackages } from '../../../lib/apiClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  const packages = await fetchPackages({ bypassCache: true });
  return NextResponse.json(
    { packages: packages.map(({ id, name }) => ({ id, name })) },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } },
  );
}
