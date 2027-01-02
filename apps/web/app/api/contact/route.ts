import { NextResponse } from 'next/server';
import { canSendContact, sendContactEmail } from '../../../lib/contactEmail';
import { canSaveContact, saveContactMessage } from '../../../lib/contactMessages';

export const dynamic = 'force-dynamic';

// A handful of messages an hour from one place is plenty; more is a robot.
const LIMIT = 6, HOUR = 3_600_000;
const seen = new Map<string, number[]>();
const tooMany = (who: string) => {
  const now = Date.now(), recent = (seen.get(who) ?? []).filter((time) => now - time < HOUR);
  if (seen.size > 2000) seen.clear();
  seen.set(who, [...recent, now]);
  return recent.length >= LIMIT;
};
const text = (value: unknown, most: number) => String(value ?? '').trim().slice(0, most);

/** Says only whether messages can arrive, and whether they are emailed too. */
export function GET() {
  return NextResponse.json({ ready: canSaveContact() || canSendContact(), email: canSendContact() });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const contact = { name: text(body?.name, 120), email: text(body?.email, 200), phone: text(body?.phone, 40), message: text(body?.message, 4000) };
  if (!contact.name || !contact.message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email)) {
    return NextResponse.json({ error: 'Missing required fields.' }, { status: 400 });
  }
  if (tooMany(request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown')) {
    return NextResponse.json({ error: 'Too many messages.' }, { status: 429 });
  }
  // The admin's Messages page keeps every message; the email is a copy. One of them is enough.
  const results = await Promise.allSettled([saveContactMessage(contact), ...(canSendContact() ? [sendContactEmail(contact)] : [])]);
  for (const result of results) if (result.status === 'rejected') console.error('[contact]', result.reason);
  if (results.some((result) => result.status === 'fulfilled')) return NextResponse.json({ success: true });
  return NextResponse.json({ error: 'Unable to send your request right now.' }, { status: 502 });
}
