import { NextRequest, NextResponse } from 'next/server';
import { getFirebaseAuth, getFirestore } from '../../../../../lib/firebase-admin';
import { getLocalPortalStaffContext } from '../../../../../lib/localPortalAccess';

export const dynamic = 'force-dynamic';

function iso(value: unknown) {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate?: unknown }).toDate === 'function') return (value as { toDate: () => Date }).toDate().toISOString();
  return value instanceof Date ? value.toISOString() : value;
}

async function staffContext(request: NextRequest) {
  const localContext = getLocalPortalStaffContext();
  if (localContext) return localContext;
  const match = (request.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i);
  if (!match) return { error: 'Sign in with a staff account.', status: 401 as const };
  let uid: string;
  try { uid = (await getFirebaseAuth().verifyIdToken(match[1])).uid; }
  catch { return { error: 'Your staff session expired. Sign in again.', status: 401 as const }; }
  const firestore = getFirestore();
  const [user, companyLink] = await Promise.all([
    firestore.collection('users').doc(uid).get(),
    firestore.collection('portalStaffCompanies').doc(uid).get(),
  ]);
  const role = String(user.data()?.role || '').toLowerCase();
  if (!user.exists || !['admin', 'staff'].includes(role)) {
    return { error: 'News access is limited to portal administrators and staff.', status: 403 as const };
  }
  const companyId = String(user.data()?.companyId || companyLink.data()?.companyId || '').trim();
  if (!companyId) return { error: 'This staff account is not linked to a portal company.', status: 403 as const };
  return { uid, companyId, firestore };
}

function parseNews(input: Record<string, unknown>) {
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  const body = typeof input.body === 'string' ? input.body.trim() : '';
  const author = typeof input.author === 'string' ? input.author.trim() : '';
  const rawTags = Array.isArray(input.tags) ? input.tags : [];
  const tags = Array.from(new Set(rawTags.filter((tag): tag is string => typeof tag === 'string').map((tag) => tag.trim()).filter(Boolean)));
  const pinned = input.pinned === true;
  if (!title || title.length > 180 || !body || body.length > 10000 || !author || author.length > 120) {
    return { error: 'Enter a title, announcement body, and author.' };
  }
  if (tags.length > 20 || tags.some((tag) => tag.length > 60)) {
    return { error: 'Use no more than 20 tags, each 60 characters or fewer.' };
  }
  return { value: { title, body, author, tags, pinned } };
}

type RouteParams = { params: Promise<{ newsId: string }> };

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const context = await staffContext(request);
  if ('error' in context) return NextResponse.json({ error: context.error }, { status: context.status });
  const { newsId } = await params;
  try {
    const ref = context.firestore.collection('portalNews').doc(newsId);
    const current = await ref.get();
    if (!current.exists || current.data()?.companyId !== context.companyId) {
      return NextResponse.json({ error: 'Announcement was not found.' }, { status: 404 });
    }
    const body = await request.json() as { news?: Record<string, unknown>; pinned?: unknown; action?: unknown };
    let update: Record<string, unknown>;
    if (body.action === 'pin' && typeof body.pinned === 'boolean') {
      update = { pinned: body.pinned };
    } else {
      const parsed = parseNews(body.news || {});
      if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
      update = parsed.value;
    }
    await ref.set({ ...update, updatedBy: context.uid, updatedAt: new Date() }, { merge: true });
    const saved = await ref.get();
    const data = saved.data()!;
    return NextResponse.json({ news: { ...data, id: ref.id, createdAt: iso(data.createdAt), updatedAt: iso(data.updatedAt) } });
  } catch {
    return NextResponse.json({ error: 'Could not update announcement.' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  const context = await staffContext(request);
  if ('error' in context) return NextResponse.json({ error: context.error }, { status: context.status });
  const { newsId } = await params;
  try {
    const ref = context.firestore.collection('portalNews').doc(newsId);
    const current = await ref.get();
    if (!current.exists || current.data()?.companyId !== context.companyId) {
      return NextResponse.json({ error: 'Announcement was not found.' }, { status: 404 });
    }
    await ref.delete();
    return NextResponse.json({ deleted: true });
  } catch {
    return NextResponse.json({ error: 'Could not delete announcement.' }, { status: 500 });
  }
}
