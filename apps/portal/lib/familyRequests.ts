import type { Prisma } from '@prisma/client';
import * as admin from 'firebase-admin';
import { GOAL_POINTS, PERFECT_MONTH, RANKS, STREAKS, isPerfectMonth, progressOf } from './achievements';
import { prisma } from './db';
import { getFirestore } from './firebase-admin';
import { ensurePointRedemptions, type RedemptionRow, type RedemptionStatus } from './pointRedemptions';
import { buildRegistrationMembershipSummaries, type RegistrationMembershipSummary } from './registrationMembership';
import { ensureRegistrationPointsInfrastructure } from './registrationPoints';

/** The phone app turns the code into a sentence in the family's language. */
export class FamilyProblem extends Error { constructor(readonly code: string, readonly status = 409) { super(code); } }

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const list = (value: unknown) => (Array.isArray(value) ? value.map(text).filter(Boolean) : []);
const receipts = { where: { status: 'ACTIVE' as const, voidedAt: null } };
export const ammanDay = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Amman', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

export type FamilyPlayer = { id: string; name: string; uid: string; registrationIds: string[] };

/** The same check as the database rules: a guardian of this player, or the player's own account. Never the shared guest account. */
export async function openFamilyPlayer(uid: string, playerId: string): Promise<FamilyPlayer> {
  if (!/^[\w-]{1,128}$/.test(playerId)) throw new FamilyProblem('NOT_YOUR_PLAYER', 403);
  const [user, player] = await Promise.all([getFirestore().doc(`users/${uid}`).get(), getFirestore().doc(`players/${playerId}`).get()]);
  const role = text(user.get('role')).toLowerCase();
  const allowed = user.exists && player.exists && ((role === 'parent' && (text(player.get('parentId')) === uid || list(player.get('guardianIds')).includes(uid)))
    || (role === 'player' && [text(user.get('playerId')), ...list(user.get('playerIds'))].includes(playerId)));
  if (!allowed) throw new FamilyProblem('NOT_YOUR_PLAYER', 403);
  return familyPlayer(uid, player);
}

const familyPlayer = (uid: string, player: admin.firestore.DocumentSnapshot): FamilyPlayer => ({
  id: player.id, uid, name: text(player.get('name')) || 'Player',
  registrationIds: Array.from(new Set([text(player.get('portalSync.registrationId')), ...list(player.get('portalSync.registrationIds')), text(player.get('portalRegistrationId'))].filter(Boolean))),
});

/** The registration the points belong to, with the balance counted now and not copied from the phone. */
async function membership(source: Prisma.TransactionClient | typeof prisma, player: FamilyPlayer) {
  const rows = await source.packageRegistration.findMany({ where: { id: { in: player.registrationIds } }, include: { receipts }, orderBy: { updatedAt: 'desc' } });
  const row = rows.find((entry) => entry.id === player.registrationIds[0]) ?? rows[0];
  if (!row) throw new FamilyProblem('NOT_LINKED');
  const summaries = await buildRegistrationMembershipSummaries(source as typeof prisma, [row]);
  return { row, summary: summaries[0] };
}

const lock = (tx: Prisma.TransactionClient, key: string) => tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))`, key);
/** A brother and a sister share the points of the family, so both wait for the same lock. */
async function lockPoints(tx: Prisma.TransactionClient, player: FamilyPlayer) {
  const rows = await tx.packageRegistration.findMany({ where: { id: { in: player.registrationIds } }, select: { id: true, customerEmail: true, customerPhone: true } });
  const keys = new Set(rows.flatMap((row) => [`points:${text(row.customerEmail).toLowerCase()}`, `points:${text(row.customerPhone)}`]).filter((key) => key !== 'points:'));
  for (const key of Array.from(keys).sort()) await lock(tx, key);
}

/** Brings the new balance to the phones of everyone with this player. */
export async function publishBalance(player: FamilyPlayer) {
  const { summary } = await membership(prisma, player);
  await getFirestore().doc(`players/${player.id}`).set({ portalOverview: { pointsBalance: summary.pointsBalance }, updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
  return summary.pointsBalance;
}
const publishSafely = (player: FamilyPlayer) => publishBalance(player).catch((error) => { console.error('[family] balance not published', error); return null; });

type Item = { id: string; name: string; pointsCost: number; quantityAvailable: number | null; status: string };
async function spend(tx: Prisma.TransactionClient, player: FamilyPlayer, input: { id: string; itemId: string; itemName: string; points: number; note?: string; createdAt?: Date }) {
  const { row, summary } = await membership(tx, player);
  const email = text(row.customerEmail).toLowerCase() || null;
  const shared = email ? await sharedPoints(tx, email) : 0;
  const own = Math.max(0, summary.pointsBalance - shared);
  if (!input.note && summary.pointsBalance < input.points) throw new FamilyProblem('NOT_ENOUGH_POINTS');
  const ownPoints = email ? Math.min(own, input.points) : input.points;
  await tx.$executeRawUnsafe(
    `INSERT INTO "PointRedemption" ("id","registrationId","customerEmail","playerId","playerName","uid","itemId","itemName","points","ownPoints","sharedPoints","note","createdAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    input.id, row.id, email, player.id, player.name, player.uid, input.itemId, input.itemName, input.points, ownPoints, input.points - ownPoints, summary.pointsBalance < input.points ? input.note : null, input.createdAt ?? new Date(),
  );
}
async function sharedPoints(tx: Prisma.TransactionClient, email: string) {
  const { loadGuestTotalPointsByEmail } = await import('./guestPointAccounts');
  return (await loadGuestTotalPointsByEmail(tx as typeof prisma, [email])).get(email)?.totalPoints ?? 0;
}

const itemRow = async (tx: Prisma.TransactionClient, id: string) => ((await tx.$queryRawUnsafe(`SELECT "id","name","pointsCost","quantityAvailable","status" FROM "PortalShopItem" WHERE "id" = $1 FOR UPDATE`, id)) as Item[])[0];
const publishStock = (id: string, quantityAvailable: number) => getFirestore().doc(`portalShopItems/${id}`).update({ quantityAvailable }).catch((error) => console.error('[family] stock not published', error));

export async function redeem(player: FamilyPlayer, itemId: string, requestId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(requestId) || !itemId) throw new FamilyProblem('BAD_REQUEST', 400);
  await Promise.all([ensurePointRedemptions(prisma), ensureRegistrationPointsInfrastructure(prisma), importOldRedemptions(player.uid)]);
  const stock = await prisma.$transaction(async (tx) => {
    await lockPoints(tx, player);
    const [known] = (await tx.$queryRawUnsafe(`SELECT "uid" FROM "PointRedemption" WHERE "id" = $1`, requestId)) as Array<{ uid: string }>;
    // The answer to the first try was lost on the way, so the phone asked again.
    if (known) { if (known.uid !== player.uid) throw new FamilyProblem('BAD_REQUEST', 400); return null; }
    const item = await itemRow(tx, itemId);
    if (!item || item.status !== 'ACTIVE') throw new FamilyProblem('ITEM_GONE');
    if (item.quantityAvailable !== null && item.quantityAvailable <= 0) throw new FamilyProblem('OUT_OF_STOCK');
    await spend(tx, player, { id: requestId, itemId, itemName: item.name, points: item.pointsCost });
    if (item.quantityAvailable === null) return null;
    await tx.$executeRawUnsafe(`UPDATE "PortalShopItem" SET "quantityAvailable" = "quantityAvailable" - 1, "updatedAt" = NOW() WHERE "id" = $1`, itemId);
    return item.quantityAvailable - 1;
  }, { maxWait: 10_000, timeout: 20_000 });
  if (stock !== null) await publishStock(itemId, stock);
  return { pointsBalance: await publishSafely(player) };
}

/**
 * Older versions of the app only wrote to the phone database. Their orders are brought here, once each,
 * so staff see them and the points stay spent.
 */
export async function importOldRedemptions(uid?: string) {
  await ensurePointRedemptions(prisma);
  const db = getFirestore();
  const found = uid ? await db.collection(`users/${uid}/shopRedemptions`).get() : await db.collectionGroup('shopRedemptions').get();
  if (found.empty) return;
  const known = new Set(((await prisma.$queryRawUnsafe(`SELECT "id" FROM "PointRedemption" WHERE "id" = ANY($1::text[])`, found.docs.map((doc) => doc.id))) as Array<{ id: string }>).map((row) => row.id));
  for (const doc of found.docs) {
    const owner = doc.ref.parent.parent?.id;
    if (known.has(doc.id) || !owner) continue;
    try {
      const player = await openFamilyPlayer(owner, text(doc.get('playerId')));
      await prisma.$transaction(async (tx) => {
        await lockPoints(tx, player);
        if (((await tx.$queryRawUnsafe(`SELECT 1 FROM "PointRedemption" WHERE "id" = $1`, doc.id)) as unknown[]).length) return;
        const itemId = text(doc.get('itemId'));
        const item = itemId ? await itemRow(tx, itemId) : undefined;
        const points = Math.max(1, Math.round(Number(doc.get('pointsCost')) || 0), item?.pointsCost ?? 0);
        await spend(tx, player, { id: doc.id, itemId, itemName: item?.name || text(doc.get('itemName')) || 'Shop item', points, note: 'Not enough points when it was ordered. Check before you hand it over.', createdAt: doc.createTime.toDate() });
      }, { maxWait: 10_000, timeout: 20_000 });
      await publishSafely(player);
    } catch (error) {
      // A deleted player or registration: nothing to hand over and no points to take.
      if (!(error instanceof FamilyProblem)) console.error('[family] old order not imported', doc.id, error);
    }
  }
}

export async function listRedemptions() {
  await ensurePointRedemptions(prisma);
  return (await prisma.$queryRawUnsafe(`SELECT * FROM "PointRedemption" ORDER BY ("status" = 'REQUESTED') DESC, "createdAt" DESC LIMIT 200`)) as RedemptionRow[];
}

/** Handed over, or cancelled: then the points and the item go back. */
export async function handleRedemption(id: string, status: Exclude<RedemptionStatus, 'REQUESTED'>, by: string) {
  await ensurePointRedemptions(prisma);
  const done = await prisma.$transaction(async (tx) => {
    const [row] = (await tx.$queryRawUnsafe(`UPDATE "PointRedemption" SET "status" = $2, "handledAt" = NOW(), "handledBy" = $3 WHERE "id" = $1 AND "status" = 'REQUESTED' RETURNING *`, id, status, by)) as RedemptionRow[];
    if (!row) return null;
    const item = status === 'CANCELLED' ? await itemRow(tx, row.itemId) : undefined;
    if (!item || item.quantityAvailable === null) return { row, stock: null };
    await tx.$executeRawUnsafe(`UPDATE "PortalShopItem" SET "quantityAvailable" = "quantityAvailable" + 1, "updatedAt" = NOW() WHERE "id" = $1`, item.id);
    return { row, stock: item.quantityAvailable + 1 };
  });
  if (!done) return false;
  if (done.stock !== null) await publishStock(done.row.itemId, done.stock);
  if (status === 'CANCELLED') {
    const player = await getFirestore().doc(`players/${done.row.playerId}`).get();
    if (player.exists) await publishSafely(familyPlayer(done.row.uid, player));
  }
  return true;
}

/** Gives the points of one achievement, once. The coach's own records decide, never the phone. */
export async function claim(player: FamilyPlayer, key: string) {
  const db = getFirestore();
  const reached = await (async () => {
    if (key.startsWith('goal:')) {
      const id = key.slice(5);
      const goal = /^[\w-]{1,128}$/.test(id) ? await db.doc(`goals/${id}`).get() : null;
      return goal?.exists && goal.get('playerId') === player.id && goal.get('status') === 'completed' ? { points: GOAL_POINTS, name: `Goal reached: ${text(goal.get('title'))}`.slice(0, 160) } : null;
    }
    const attendance = (await db.collection('attendance').where('playerId', '==', player.id).get()).docs
      .map((doc) => ({ at: doc.get('recordedAt')?.toDate?.() as Date | undefined, status: text(doc.get('status')) }))
      .filter((entry): entry is { at: Date; status: string } => entry.at instanceof Date)
      .map((entry) => ({ day: ammanDay(entry.at), status: entry.status }));
    const progress = progressOf(attendance);
    const rank = RANKS.find((entry) => entry.key === key);
    if (rank) return progress.attended >= rank.days ? rank : null;
    const streak = STREAKS.find((entry) => entry.key === key);
    if (streak) return progress.best >= streak.days ? { points: streak.points, name: `${streak.days} trainings in a row` } : null;
    const [year, month] = ammanDay(new Date()).split('-').map(Number);
    const last = new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7);
    if (key === `month:${last}`) return isPerfectMonth(attendance, last) ? { points: PERFECT_MONTH.points, name: `Perfect month ${last}` } : null;
    throw new FamilyProblem('BAD_REQUEST', 400);
  })();
  if (!reached) throw new FamilyProblem('NOT_REACHED');
  await ensureRegistrationPointsInfrastructure(prisma);
  const { row } = await membership(prisma, player);
  const added = await prisma.$executeRawUnsafe(
    `INSERT INTO "RegistrationPointAdjustment" ("id","registrationId","change","reason","createdBy","createdAt") VALUES ($1,$2,$3,$4,'Phone app',NOW()) ON CONFLICT ("id") DO NOTHING`,
    `achievement:${player.id}:${key}`, row.id, reached.points, reached.name,
  );
  await db.doc(`players/${player.id}`).set({ achievements: { [key]: reached.points } }, { merge: true });
  return { points: added ? reached.points : 0, pointsBalance: await publishSafely(player) };
}

/** Only the answer is kept. The academy still takes the payment and starts the month itself. */
export async function answerRenewal(player: FamilyPlayer, answer: unknown) {
  if (answer !== 'yes' && answer !== 'no' && answer !== null) throw new FamilyProblem('BAD_REQUEST', 400);
  await getFirestore().doc(`players/${player.id}`).set({ familyRequests: { renewal: answer ? { answer, at: admin.firestore.FieldValue.serverTimestamp(), by: player.uid } : admin.firestore.FieldValue.delete() } }, { merge: true });
  return { ok: true };
}

export async function reportAbsence(player: FamilyPlayer, day: unknown, reason: unknown) {
  const today = ammanDay(new Date());
  const latest = ammanDay(new Date(Date.now() + 14 * 86_400_000));
  if (day !== null && (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day < today || day > latest)) throw new FamilyProblem('BAD_REQUEST', 400);
  const why = ['sick', 'travel', 'school', 'other'].includes(text(reason)) ? text(reason) : 'other';
  await getFirestore().doc(`players/${player.id}`).set({ familyRequests: { absence: day ? { day, reason: why, at: admin.firestore.FieldValue.serverTimestamp(), by: player.uid } : admin.firestore.FieldValue.delete() } }, { merge: true });
  return { ok: true };
}

export type RenewalRow = { id: string; name: string; phone: string; packageName: string; left: number; unit: 'days' | 'sessions'; endedDaysAgo: number | null; answer: 'yes' | 'no' | null; answeredAt: string | null; hasApp: boolean };
const DAY = 86_400_000;
/** Same limits as the phone app (Player.renewalDue): 5 days or 2 sessions left, and up to 30 days after the end. */
export function renewalDue(summary: Pick<RegistrationMembershipSummary, 'status' | 'trackingType' | 'daysLeft' | 'sessionsRemaining' | 'waiting' | 'periodEndsAt'>, now = Date.now()) {
  if (summary.waiting || !['ACTIVE', 'EXPIRING_SOON', 'EXPIRED'].includes(summary.status)) return false;
  const ended = summary.periodEndsAt ? (now - Date.parse(summary.periodEndsAt)) / DAY : 0;
  if (ended > 30) return false;
  return summary.trackingType === 'SESSIONS' ? (summary.sessionsRemaining ?? 99) <= 2 : summary.daysLeft <= 5 || (summary.trackingType === 'BOTH' && (summary.sessionsRemaining ?? 99) <= 2);
}
