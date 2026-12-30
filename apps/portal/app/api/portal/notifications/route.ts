import { NextRequest, NextResponse } from 'next/server';
import { PORTAL_SESSION_COOKIE, readPortalSession } from '../../../../lib/authSession';
import { prisma } from '../../../../lib/db';
import { getFirestore } from '../../../../lib/firebase-admin';
import { matchRegistrationPlayers } from '../../../../lib/registrationPlayers';
import { pushSafely } from '../../../../lib/phonePush';
import { hasSameRequestOrigin } from '../../../../lib/requestOrigin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// The announcement is saved first (the app lists it under messages), then the
// portal itself sends the phone notification.
const KINDS = ['event', 'change', 'praise'];
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const list = (value: unknown) => (Array.isArray(value) ? value.map(text).filter(Boolean) : []);
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

type Family = { players: Set<string>; phone: boolean };
type Player = { id: string; name: string; team: string; packages: string[]; viewers: string[] };
// The registrations page shows this old name as "Basketball - Men" too.
const packageLabel = (name: string) => (name.trim().toLowerCase() === 'basketball - young men' ? 'Basketball - Men' : name.trim());

async function loadAudience() {
  const [players, users, links, registrations] = await Promise.all([
    getFirestore().collection('players').get(),
    getFirestore().collection('users').select('role', 'playerId', 'playerIds', 'fcmToken').get(),
    getFirestore().collection('portalVideoRecipientLinks').get(),
    prisma.packageRegistration.findMany({ where: { status: 'ACTIVE', isFrozen: false }, select: { id: true, packageName: true } }),
  ]);
  // A group is a package: its players are the ones with a registration that is active and not frozen.
  const matches = matchRegistrationPlayers(registrations.map((row) => row.id), players.docs, links.docs);
  const packages = new Map<string, { players: Set<string>; notLinked: number }>();
  const packagesOf = new Map<string, Set<string>>();
  for (const row of registrations) {
    const label = packageLabel(row.packageName);
    const entry = packages.get(label) ?? { players: new Set<string>(), notLinked: 0 };
    const player = matches.get(row.id);
    if (player) {
      entry.players.add(player.id);
      packagesOf.set(player.id, (packagesOf.get(player.id) ?? new Set<string>()).add(label));
    } else entry.notLinked += 1;
    packages.set(label, entry);
  }
  const accounts = new Map(users.docs.map((doc) => [doc.id, doc.data()]));
  const linked = new Map<string, string[]>();
  for (const [uid, data] of accounts) {
    for (const playerId of [text(data.playerId), ...list(data.playerIds)]) {
      if (playerId) linked.set(playerId, [...(linked.get(playerId) ?? []), uid]);
    }
  }
  const families = new Map<string, Family>();
  const roster: Player[] = players.docs.map((doc) => {
    const data = doc.data();
    // The guest account is shared by many people, so it never gets a family's messages.
    const viewers = Array.from(new Set([text(data.parentId), ...list(data.guardianIds), ...(linked.get(doc.id) ?? [])]))
      .filter((uid) => accounts.has(uid) && ['parent', 'player'].includes(text(accounts.get(uid)?.role).toLowerCase()));
    const name = text(data.name) || 'Unnamed player';
    for (const uid of viewers) {
      const family = families.get(uid) ?? { players: new Set<string>(), phone: Boolean(text(accounts.get(uid)?.fcmToken)) };
      family.players.add(name);
      families.set(uid, family);
    }
    return { id: doc.id, name, team: text(data.groupName ?? data.group ?? data.teamName ?? data.team), packages: Array.from(packagesOf.get(doc.id) ?? []), viewers };
  });
  return { roster, families, packages };
}

function reach(roster: Player[], families: Map<string, Family>) {
  const viewerIds = Array.from(new Set(roster.flatMap((player) => player.viewers))).sort();
  return { viewerIds, families: viewerIds.length, phones: viewerIds.filter((uid) => families.get(uid)?.phone).length };
}

export async function GET(request: NextRequest) {
  if (!(await readPortalSession(request.cookies.get(PORTAL_SESSION_COOKIE)?.value))) return fail('Please sign in again.', 401);
  try {
    const [{ roster, families, packages }, recent] = await Promise.all([
      loadAudience(),
      getFirestore().collection('announcements').orderBy('createdAt', 'desc').limit(15).get(),
    ]);
    const count = (players: Player[]) => {
      const { families: total, phones } = reach(players, families);
      return { families: total, phones };
    };
    const history = await Promise.all(recent.docs.map(async (doc) => {
      const data = doc.data();
      const receipts = await doc.ref.collection('receipts').select('reply').get();
      return {
        id: doc.id,
        title: text(data.title),
        body: text(data.body),
        audience: text(data.audience) || 'all',
        sender: text(data.coachName),
        askReply: data.askReply === true,
        sentAt: data.createdAt?.toDate?.().toISOString() ?? null,
        families: list(data.viewerIds).length,
        seen: receipts.size,
        coming: receipts.docs.filter((receipt) => receipt.get('reply') === 'coming').length,
      };
    }));
    return NextResponse.json({
      everyone: count(roster),
      groups: Array.from(packages, ([name, entry]) => ({ name, players: entry.players.size, notLinked: entry.notLinked, ...count(roster.filter((player) => entry.players.has(player.id))) })).sort((a, b) => a.name.localeCompare(b.name)),
      players: roster.map((player) => ({ id: player.id, name: player.name, group: player.packages.join(', ') || player.team, ...count([player]) })).sort((a, b) => a.name.localeCompare(b.name)),
      history,
    });
  } catch (error) {
    console.error('[notifications] load failed', error);
    return fail('Could not load the families. Refresh and try again.', 503);
  }
}

export async function POST(request: NextRequest) {
  const session = await readPortalSession(request.cookies.get(PORTAL_SESSION_COOKIE)?.value);
  if (!session) return fail('Please sign in again.', 401);
  if (!hasSameRequestOrigin(request)) return fail('Request rejected.', 403);
  const input = await request.json().catch(() => null);
  const id = text(input?.id);
  const title = text(input?.title);
  const body = text(input?.body);
  const titleAr = text(input?.titleAr);
  const bodyAr = text(input?.bodyAr);
  const kind = text(input?.kind);
  const scope = text(input?.scope);
  const target = text(input?.target);
  if (!/^[0-9a-f-]{36}$/.test(id) || !KINDS.includes(kind) || !['all', 'group', 'player'].includes(scope)) return fail('Refresh the page and try again.', 400);
  if (!title || !body) return fail('Write a title and a message.', 400);
  if (title.length > 80 || titleAr.length > 80 || body.length > 1000 || bodyAr.length > 1000) return fail('The title or message is too long.', 400);
  try {
    const { roster, families } = await loadAudience();
    const chosen = roster.filter((player) => scope === 'all' || (scope === 'group' ? player.packages.includes(target) : player.id === target));
    const result = reach(target || scope === 'all' ? chosen : [], families);
    if (!result.families) return fail('Nobody in this choice has an app account yet.', 409);
    // The person confirmed a number of families. Never send to a different one.
    if (result.families !== input?.expectedFamilies) return fail('The list of families just changed. Check the number and send again.', 409);
    const ref = getFirestore().collection('announcements').doc(id);
    const sentAt = new Date();
    const batch = getFirestore().batch();
    batch.create(ref, {
      title, body, titleAr, bodyAr, kind,
      audience: scope === 'all' ? 'all' : scope === 'group' ? target : chosen[0].name,
      coachId: '', coachName: 'Infinity Sports',
      askReply: kind === 'event' && input?.askReply === true,
      viewerIds: result.viewerIds, createdAt: sentAt, source: 'portal', pushedBy: 'portal',
    });
    // Kept apart because families can read the announcement itself.
    batch.create(ref.collection('audit').doc('sent'), { by: session.email, at: sentAt });
    try {
      await batch.commit();
    } catch (error: any) {
      // Pressing Send twice, or a retry after a lost answer, never sends twice.
      if (error?.code !== 6) throw error;
      return NextResponse.json({ ok: true, families: result.families, phones: result.phones });
    }
    const phones = await pushSafely({ tag: id, title, body, data: { route: 'announcement', targetId: id }, viewerIds: result.viewerIds });
    return NextResponse.json({ ok: true, families: result.families, phones });
  } catch (error) {
    console.error('[notifications] send failed', error);
    return fail('It could not be sent. Try again.', 500);
  }
}
