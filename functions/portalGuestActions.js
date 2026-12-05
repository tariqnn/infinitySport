const crypto = require("node:crypto");
const { Pool } = require("pg");
const admin = require("firebase-admin");

let pool;

function normalizeEmail(value) {
  return String(value ?? "").trim().toLowerCase();
}

function guestCollections() {
  const configured = String(process.env.FIRESTORE_GUEST_ACCESS_COLLECTIONS || "guestAccess")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return [...new Set(configured)];
}

function getPool(databaseUrl) {
  if (!pool) {
    const sslRequired = /sslmode=require/i.test(databaseUrl) || /neon\.tech/i.test(databaseUrl);
    pool = new Pool({
      connectionString: databaseUrl,
      max: 3,
      idleTimeoutMillis: 30_000,
      ssl: sslRequired ? { rejectUnauthorized: false } : undefined,
    });
    pool.on("error", (error) => {
      console.error("[portal-guest-actions] postgres pool error", error);
    });
  }
  return pool;
}

async function ensureGuestTables(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS "BookingRewardPointAdjustment" (
      "id" TEXT PRIMARY KEY,
      "bookingId" TEXT NOT NULL REFERENCES "Booking"("id") ON DELETE CASCADE,
      "customerEmail" TEXT NOT NULL,
      "change" INTEGER NOT NULL CHECK ("change" > 0),
      "reason" TEXT NOT NULL,
      "source" TEXT NOT NULL,
      "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS "BookingRewardPointAdjustment_bookingId_key"
      ON "BookingRewardPointAdjustment" ("bookingId");
    CREATE INDEX IF NOT EXISTS "BookingRewardPointAdjustment_customerEmail_idx"
      ON "BookingRewardPointAdjustment" (LOWER("customerEmail"));
    CREATE INDEX IF NOT EXISTS "BookingRewardPointAdjustment_createdAt_idx"
      ON "BookingRewardPointAdjustment" ("createdAt");
    CREATE TABLE IF NOT EXISTS "GuestPointAdjustment" (
      "id" TEXT PRIMARY KEY,
      "customerEmail" TEXT NOT NULL,
      "change" INTEGER NOT NULL,
      "reason" TEXT NOT NULL,
      "createdBy" TEXT NULL,
      "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS "GuestPointAdjustment_customerEmail_idx"
      ON "GuestPointAdjustment" (LOWER("customerEmail"));
    CREATE INDEX IF NOT EXISTS "GuestPointAdjustment_createdAt_idx"
      ON "GuestPointAdjustment" ("createdAt");
    CREATE TABLE IF NOT EXISTS "GuestAccountDeletion" (
      "customerEmail" TEXT PRIMARY KEY,
      "deletedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS "GuestAccountDeletion_deletedAt_idx"
      ON "GuestAccountDeletion" ("deletedAt");
  `);
}

async function withClient(databaseUrl, callback) {
  const client = await getPool(databaseUrl).connect();
  try {
    return await callback(client);
  } finally {
    client.release();
  }
}

async function loadTotals(client, email) {
  const result = await client.query(
    `SELECT
       COALESCE((SELECT SUM("change") FROM "BookingRewardPointAdjustment" WHERE LOWER("customerEmail") = $1), 0)::int AS reward,
       COALESCE((SELECT SUM("change") FROM "GuestPointAdjustment" WHERE LOWER("customerEmail") = $1), 0)::int AS manual`,
    [email],
  );
  const rewardPoints = Math.max(0, Number(result.rows[0]?.reward || 0));
  const manualPoints = Number(result.rows[0]?.manual || 0);
  return {
    rewardPoints,
    manualPoints,
    totalPoints: Math.max(0, rewardPoints + manualPoints),
  };
}

function rowEmail(data, fallback) {
  return normalizeEmail(data.email || data.guestEmail || data.customerEmail || fallback);
}

async function updateGuestMirror({ firestore, email, collectionId, docId, totals }) {
  const allowed = new Set(guestCollections());
  const targetCollection = collectionId || "guestAccess";
  const targetId = docId || email;
  if (!allowed.has(targetCollection) || !targetId) {
    throw new Error("Guest account reference is invalid.");
  }

  const ref = firestore.collection(targetCollection).doc(targetId);
  const snapshot = await ref.get();
  if (!snapshot.exists || rowEmail(snapshot.data() || {}, snapshot.id) !== email) {
    throw new Error("Guest account changed. Refresh the list and retry.");
  }

  await ref.set({
    pointsBalance: totals.totalPoints,
    bookingPointsBalance: totals.rewardPoints,
    manualPointsBalance: totals.manualPoints,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    source: "portal",
  }, { merge: true });
}

async function addGuestPointAdjustment({
  databaseUrl,
  firestore,
  email: rawEmail,
  points,
  reason,
  createdBy,
  requestId,
  collectionId,
  docId,
}) {
  const email = normalizeEmail(rawEmail);
  const change = Math.round(Number(points));
  const cleanReason = String(reason ?? "").trim();
  const id = String(requestId || crypto.randomUUID());
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid guest email.");
  if (!Number.isSafeInteger(change) || change === 0 || Math.abs(change) > 1_000_000) {
    throw new Error("Points change must be a non-zero whole number within the allowed range.");
  }
  if (!cleanReason || cleanReason.length > 500) throw new Error("Reason is required and must be 500 characters or fewer.");
  if (!/^[A-Za-z0-9_-]{12,128}$/.test(id)) throw new Error("Invalid adjustment request id.");

  const totals = await withClient(databaseUrl, async (client) => {
    await ensureGuestTables(client);
    await client.query("BEGIN");
    try {
      await client.query(
        `INSERT INTO "GuestPointAdjustment" ("id", "customerEmail", "change", "reason", "createdBy", "createdAt")
         VALUES ($1, $2, $3, $4, $5, NOW()) ON CONFLICT ("id") DO NOTHING`,
        [id, email, change, cleanReason, createdBy || null],
      );
      const balance = await loadTotals(client, email);
      await client.query("COMMIT");
      return balance;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });

  await updateGuestMirror({ firestore, email, collectionId, docId, totals });
  return totals;
}

async function listGuestPointAdjustments({ databaseUrl, email: rawEmail }) {
  const email = normalizeEmail(rawEmail);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid guest email.");
  return withClient(databaseUrl, async (client) => {
    await ensureGuestTables(client);
    const result = await client.query(
      `SELECT "id", "customerEmail", "change", "reason", "createdBy", "createdAt"
       FROM "GuestPointAdjustment" WHERE LOWER("customerEmail") = $1
       ORDER BY "createdAt" DESC LIMIT 100`,
      [email],
    );
    return result.rows.map((row) => ({
      id: row.id,
      customerEmail: normalizeEmail(row.customerEmail),
      change: Number(row.change || 0),
      reason: row.reason,
      createdBy: row.createdBy || null,
      createdAt: new Date(row.createdAt).toISOString(),
    }));
  });
}

async function deleteGuestAccount({ databaseUrl, firestore, email: rawEmail, collectionId, docId }) {
  const email = normalizeEmail(rawEmail);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Enter a valid guest email.");
  }
  const targetCollection = collectionId || "guestAccess";
  const targetId = docId || email;
  if (!new Set(guestCollections()).has(targetCollection) || !targetId) {
    throw new Error("Guest account reference is invalid.");
  }
  const ref = firestore.collection(targetCollection).doc(targetId);
  const snapshot = await ref.get();
  if (snapshot.exists && rowEmail(snapshot.data() || {}, snapshot.id) !== email) {
    throw new Error("Guest account changed. Refresh the list and retry.");
  }
  if (snapshot.exists) await ref.delete();

  await withClient(databaseUrl, async (client) => {
    await ensureGuestTables(client);
    await client.query(
      `INSERT INTO "GuestAccountDeletion" ("customerEmail", "deletedAt") VALUES ($1, NOW())
       ON CONFLICT ("customerEmail") DO UPDATE SET "deletedAt" = NOW()`,
      [email],
    );
  });
  return { success: true };
}

module.exports = {
  addGuestPointAdjustment,
  listGuestPointAdjustments,
  deleteGuestAccount,
};
