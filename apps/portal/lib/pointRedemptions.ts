import type { PrismaClient } from "@prisma/client";

type Source = Pick<PrismaClient, "$executeRawUnsafe" | "$queryRawUnsafe">;
export type RedemptionStatus = "REQUESTED" | "DELIVERED" | "CANCELLED";
export type RedemptionRow = {
  id: string; registrationId: string | null; customerEmail: string | null; playerId: string; playerName: string; uid: string;
  itemId: string; itemName: string; points: number; ownPoints: number; sharedPoints: number; status: RedemptionStatus; note: string | null;
  createdAt: Date | string; handledAt: Date | string | null; handledBy: string | null;
};

const state = globalThis as unknown as { __portalPointRedemptions?: Promise<void> };

/**
 * What families spent in the phone app's shop. Points a player earned are taken from the registration,
 * points of the whole family (court bookings) are taken from the email, so nobody can spend them twice.
 */
export function ensurePointRedemptions(prisma: Source): Promise<void> {
  return (state.__portalPointRedemptions ??= (async () => {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "PointRedemption" (
        "id" TEXT PRIMARY KEY,
        "registrationId" TEXT NULL,
        "customerEmail" TEXT NULL,
        "playerId" TEXT NOT NULL,
        "playerName" TEXT NOT NULL,
        "uid" TEXT NOT NULL,
        "itemId" TEXT NOT NULL,
        "itemName" TEXT NOT NULL,
        "points" INTEGER NOT NULL CHECK ("points" > 0),
        "ownPoints" INTEGER NOT NULL CHECK ("ownPoints" >= 0),
        "sharedPoints" INTEGER NOT NULL CHECK ("sharedPoints" >= 0),
        "status" TEXT NOT NULL DEFAULT 'REQUESTED',
        "note" TEXT NULL,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "handledAt" TIMESTAMPTZ NULL,
        "handledBy" TEXT NULL
      );
    `);
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "PointRedemption_registrationId_idx" ON "PointRedemption" ("registrationId");`);
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "PointRedemption_customerEmail_idx" ON "PointRedemption" (LOWER("customerEmail"));`);
  })().catch((error) => { state.__portalPointRedemptions = undefined; throw error; }));
}

export async function loadSpentByRegistrationId(prisma: Source, ids: string[]): Promise<Map<string, number>> {
  if (!ids.length) return new Map();
  await ensurePointRedemptions(prisma);
  const rows = (await prisma.$queryRawUnsafe(
    `SELECT "registrationId" AS "key", SUM("ownPoints") AS "spent" FROM "PointRedemption" WHERE "status" <> 'CANCELLED' AND "registrationId" = ANY($1::text[]) GROUP BY 1`, ids,
  )) as Array<{ key: string; spent: unknown }>;
  return new Map(rows.map((row) => [row.key, Number(row.spent)]));
}

export async function loadSpentByEmail(prisma: Source, emails: string[]): Promise<Map<string, number>> {
  if (!emails.length) return new Map();
  await ensurePointRedemptions(prisma);
  const rows = (await prisma.$queryRawUnsafe(
    `SELECT LOWER("customerEmail") AS "key", SUM("sharedPoints") AS "spent" FROM "PointRedemption" WHERE "status" <> 'CANCELLED' AND LOWER("customerEmail") = ANY($1::text[]) GROUP BY 1`, emails,
  )) as Array<{ key: string; spent: unknown }>;
  return new Map(rows.map((row) => [row.key, Number(row.spent)]));
}
