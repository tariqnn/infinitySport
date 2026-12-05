const crypto = require("node:crypto");
const { Pool } = require("pg");
const admin = require("firebase-admin");

let pool;

const DEFAULT_COURTS = [
  ["Basketball AC", 40],
  ["Basketball 3x3", 30],
  ["Padel", 35],
  ["Volleyball", 35],
];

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
      console.error("[portal-booking-settings] postgres pool error", error);
    });
  }
  return pool;
}

function normalizeRates(value) {
  if (!Array.isArray(value) || value.length === 0 || value.length > 50) {
    throw new Error("Add at least one court rate.");
  }
  const names = new Set();
  return value.map((item) => {
    const name = String(item?.name ?? "").trim();
    const hourlyRate = Math.round(Number(item?.hourlyRate));
    const rewardPointsPerHour = Math.round(Number(item?.rewardPointsPerHour));
    const key = name.toLocaleLowerCase();
    if (!name || name.length > 120) throw new Error("Court name is required and must be 120 characters or fewer.");
    if (names.has(key)) throw new Error(`Duplicate court name: ${name}`);
    if (!Number.isSafeInteger(hourlyRate) || hourlyRate <= 0) throw new Error(`Hourly rate must be greater than zero for ${name}.`);
    if (!Number.isSafeInteger(rewardPointsPerHour) || rewardPointsPerHour < 0) throw new Error(`Reward points per hour cannot be negative for ${name}.`);
    names.add(key);
    return { name, hourlyRate, rewardPointsPerHour };
  });
}

async function updateBookingCourtRates({ databaseUrl, firestore, rates: rawRates, createdBy }) {
  const rates = normalizeRates(rawRates);
  const client = await getPool(databaseUrl).connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS "CourtRate" (
        "courtType" TEXT PRIMARY KEY,
        "hourlyRate" INTEGER NOT NULL CHECK ("hourlyRate" > 0),
        "rewardPointsPerHour" INTEGER NOT NULL DEFAULT 10 CHECK ("rewardPointsPerHour" >= 0),
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await client.query(`
      ALTER TABLE "CourtRate"
      ADD COLUMN IF NOT EXISTS "rewardPointsPerHour" INTEGER NOT NULL DEFAULT 10
    `);
    for (const [courtType, hourlyRate] of DEFAULT_COURTS) {
      await client.query(
        `INSERT INTO "CourtRate" ("courtType", "hourlyRate", "rewardPointsPerHour", "createdAt", "updatedAt")
         VALUES ($1,$2,10,NOW(),NOW()) ON CONFLICT ("courtType") DO NOTHING`,
        [courtType, hourlyRate],
      );
    }

    await client.query("BEGIN");
    try {
      for (const rate of rates) {
        await client.query(
          `INSERT INTO "CourtRate" ("courtType", "hourlyRate", "rewardPointsPerHour", "createdAt", "updatedAt")
           VALUES ($1,$2,$3,NOW(),NOW())
           ON CONFLICT ("courtType") DO UPDATE SET "hourlyRate"=EXCLUDED."hourlyRate", "rewardPointsPerHour"=EXCLUDED."rewardPointsPerHour", "updatedAt"=NOW()`,
          [rate.name, rate.hourlyRate, rate.rewardPointsPerHour],
        );
      }
      await client.query(
        `INSERT INTO "BookingAuditLog" (id, action, payload, "createdByAdminId", "createdAt")
         VALUES ($1,$2,$3::jsonb,$4,NOW())`,
        [crypto.randomUUID(), "COURT_RATES_UPDATED", JSON.stringify({ rates }), createdBy || null],
      );
      const result = await client.query(
        `SELECT "courtType", "hourlyRate", "rewardPointsPerHour" FROM "CourtRate" ORDER BY "courtType"`,
      );
      await client.query("COMMIT");

      const byName = new Map(result.rows.map((row) => [row.courtType, row]));
      const courts = [...new Set([...DEFAULT_COURTS.map(([name]) => name), ...byName.keys()])]
        .sort((a, b) => a.localeCompare(b))
        .map((name) => {
          const row = byName.get(name);
          const fallbackRate = DEFAULT_COURTS.find(([court]) => court === name)?.[1] || 30;
          return {
            name,
            hourlyRate: Number(row?.hourlyRate ?? fallbackRate),
            rewardPointsPerHour: Number(row?.rewardPointsPerHour ?? 10),
          };
        });
      await firestore.collection("portalBookingConfig").doc("current").set({
        courts,
        sources: ["WEBSITE", "APP", "ADMIN"],
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAtIso: new Date().toISOString(),
        source: "portal",
      }, { merge: true });
      return courts;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    }
  } finally {
    client.release();
  }
}

module.exports = { updateBookingCourtRates };
