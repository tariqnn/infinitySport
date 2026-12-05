const crypto = require("node:crypto");
const { syncCanonicalRegistrationById } = require("./directPortalSync");

const nowStamp = () => new Date().toISOString();
const clean = (value) => String(value ?? "").trim();
const nullable = (value) => clean(value) || null;
const asInteger = (value, label, { nullable: allowNull = false, min = 0, max = 1000000 } = {}) => {
  if (allowNull && (value === null || value === "" || value === undefined)) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) throw new Error(`${label} is out of range.`);
  return Math.round(parsed);
};
const asDate = (value, label, allowNull = true) => {
  if ((value === null || value === "") && allowNull) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new Error(`${label} is invalid.`);
  return parsed;
};
const updateInbox = (firestore, collection, id, data) => firestore.collection(collection).doc(id).set({
  ...data,
  updatedAt: require("firebase-admin").firestore.FieldValue.serverTimestamp(),
  updatedAtIso: nowStamp(),
}, { merge: true });

async function claimInboxAction(ref) {
  return ref.firestore.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists || snapshot.data()?.status !== "PENDING") return false;
    transaction.update(ref, {
      status: "PROCESSING",
      processingAt: require("firebase-admin").firestore.FieldValue.serverTimestamp(),
      updatedAt: require("firebase-admin").firestore.FieldValue.serverTimestamp(),
      updatedAtIso: nowStamp(),
    });
    return true;
  });
}

async function ensureProfile(client, registration) {
  let result = await client.query(
    'SELECT "playerCode", "currentCycle" FROM "RegistrationProfile" WHERE "registrationId"=$1',
    [registration.id],
  );
  if (result.rowCount) return result.rows[0];
  await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", ["portal-registration-player-code"]);
  result = await client.query(
    `SELECT "playerCode" FROM "RegistrationProfile" WHERE "playerCode" LIKE 'PLR-%' ORDER BY "playerCode" DESC LIMIT 1`,
  );
  const match = clean(result.rows[0]?.playerCode).match(/^PLR-(\d+)$/);
  const playerCode = `PLR-${String(match ? Number(match[1]) + 1 : 1).padStart(6, "0")}`;
  await client.query(
    'INSERT INTO "RegistrationProfile" ("registrationId","playerCode","currentCycle","createdAt","updatedAt") VALUES ($1,$2,1,NOW(),NOW()) ON CONFLICT ("registrationId") DO NOTHING',
    [registration.id, playerCode],
  );
  result = await client.query(
    'SELECT "playerCode", "currentCycle" FROM "RegistrationProfile" WHERE "registrationId"=$1',
    [registration.id],
  );
  if (!result.rowCount) throw new Error("Could not initialize the registration profile.");
  return result.rows[0];
}

function registrationEditData(input) {
  const data = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const set = [];
  const values = [];
  const put = (column, value) => { values.push(value); set.push(`"${column}"=$${values.length}`); };
  if (data.customerName !== undefined) {
    const value = clean(data.customerName);
    if (!value || value.length > 160) throw new Error("Customer name is required and must be under 160 characters.");
    put("customerName", value);
  }
  if (data.customerPhone !== undefined) {
    const value = clean(data.customerPhone);
    if (!value || value.length > 60) throw new Error("Customer phone is required and must be under 60 characters.");
    put("customerPhone", value);
  }
  if (data.customerEmail !== undefined) {
    const value = clean(data.customerEmail).toLowerCase();
    if (value && (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))) throw new Error("Enter a valid email address.");
    put("customerEmail", value || null);
  }
  if (data.customerAge !== undefined) put("customerAge", asInteger(data.customerAge, "Age", { nullable: true, max: 120 }));
  if (data.sessionsLeft !== undefined) put("sessionsLeft", asInteger(data.sessionsLeft, "Sessions left", { nullable: true }));
  if (data.sessionsUsedOverride !== undefined) put("sessionsUsedOverride", asInteger(data.sessionsUsedOverride, "Sessions used", { nullable: true }));
  if (data.sessionsPerWeek !== undefined) put("sessionsPerWeek", asInteger(data.sessionsPerWeek, "Sessions per week", { nullable: true, max: 14 }));
  if (data.durationMonths !== undefined) put("durationMonths", asInteger(data.durationMonths, "Duration", { min: 1, max: 36 }));
  if (data.status !== undefined) {
    const value = clean(data.status).toUpperCase();
    if (!["ACTIVE", "EXPIRED", "CANCELLED"].includes(value)) throw new Error("Registration status is invalid.");
    put("status", value);
  }
  if (data.isFrozen !== undefined) {
    if (typeof data.isFrozen !== "boolean") throw new Error("Frozen state is invalid.");
    put("isFrozen", data.isFrozen);
    put("frozenAt", data.isFrozen ? new Date() : null);
  }
  if (data.periodStartsAt !== undefined) put("periodStartsAt", asDate(data.periodStartsAt, "Start date"));
  if (data.periodEndsAt !== undefined) put("periodEndsAt", asDate(data.periodEndsAt, "End date"));
  if (data.nextPaymentDate !== undefined) put("nextPaymentDate", asDate(data.nextPaymentDate, "Next payment date"));
  if (data.planLabel !== undefined) put("planLabel", clean(data.planLabel) || null);
  if (data.basePriceJod !== undefined || data.discountType !== undefined || data.discountValue !== undefined || data.discountReason !== undefined) {
    const base = asInteger(data.basePriceJod, "Base price", { min: 0 });
    const discountType = clean(data.discountType || "NONE").toUpperCase();
    if (!["NONE", "PERCENT", "AMOUNT"].includes(discountType)) throw new Error("Discount type is invalid.");
    const discountValue = discountType === "NONE" ? null : asInteger(data.discountValue, "Discount", { min: 0, max: discountType === "PERCENT" ? 100 : 1000000 });
    const discountReason = discountType === "NONE" ? null : clean(data.discountReason);
    if (discountType !== "NONE" && !discountReason) throw new Error("A reason is required when applying a discount.");
    const final = discountType === "PERCENT" ? Math.max(0, base - Math.round(base * discountValue / 100))
      : discountType === "AMOUNT" ? Math.max(0, base - discountValue) : base;
    put("basePriceJod", base);
    put("discountType", discountType);
    put("discountValue", discountValue);
    put("discountReason", discountReason || null);
    put("finalPriceJod", final);
    put("discountAppliedAt", discountType === "NONE" ? null : new Date());
    put("discountAppliedBy", discountType === "NONE" ? null : nullable(data.actorId));
  }
  if (!set.length) throw new Error("No registration changes were provided.");
  return { set, values };
}

async function processRegistrationAction({ firestore, databaseUrl, snapshotId, payload }) {
  const collection = "portalRegistrationActionInbox";
  const actionRef = firestore.collection(collection).doc(snapshotId);
  if (payload.source !== "APP" || payload.status !== "PENDING" || !clean(payload.actorId) || !await claimInboxAction(actionRef)) return;
  const registrationId = clean(payload.registrationId);
  const operation = clean(payload.operation).toUpperCase();
  const input = payload.data && typeof payload.data === "object" ? payload.data : {};
  const allowed = new Set(["MARK_PAID", "MARK_UNPAID", "SESSION_ADJUSTMENT", "UPDATE"]);
  if (!registrationId || !allowed.has(operation)) {
    await updateInbox(firestore, collection, snapshotId, { status: "ERROR", syncError: "Registration action is invalid.", dbImported: false });
    return;
  }
  const { Client } = require("pg");
  const client = new Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
  let committed = false;
  try {
    await client.connect();
    await client.query("BEGIN");
    const found = await client.query('SELECT * FROM "PackageRegistration" WHERE id=$1 FOR UPDATE', [registrationId]);
    if (!found.rowCount) throw new Error("Registration no longer exists.");
    const row = found.rows[0];
    const profile = await ensureProfile(client, row);
    const cycle = Math.max(1, Math.round(Number(profile.currentCycle || 1)));
    if (operation === "MARK_PAID") {
      const amount = asInteger(input.amountPaid, "Payment amount");
      const method = clean(input.paymentMethod || "CASH").toUpperCase();
      const note = clean(input.privateNote);
      if (!["CASH", "CARD", "TRANSFER", "OTHER"].includes(method)) throw new Error("Payment method is invalid.");
      if (!note || note.length > 5000) throw new Error("A payment note is required.");
      if (Number(row.finalPriceJod) > 0 && amount <= 0) throw new Error("Payment amount must be greater than zero.");
      const start = row.periodStartsAt || row.createdAt || new Date();
      const periodKey = clean(input.paymentPeriodKey) || `${new Date(start).getFullYear()}-${String(new Date(start).getMonth() + 1).padStart(2, "0")}`;
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodKey)) throw new Error("Payment month must use YYYY-MM format.");
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", ["portal-registration-receipt-id"]);
      const year = new Date().getFullYear();
      const prefix = `RCP-${year}-`;
      const latest = await client.query('SELECT "receiptId" FROM "Receipt" WHERE "receiptId" LIKE $1 ORDER BY "receiptId" DESC LIMIT 1', [`${prefix}%`]);
      const match = clean(latest.rows[0]?.receiptId).match(/^RCP-\d{4}-(\d+)$/);
      const receiptId = `${prefix}${String(match ? Number(match[1]) + 1 : 1).padStart(4, "0")}`;
      await client.query(
        `INSERT INTO "Receipt" (id,"receiptId","registrationId","personName","personPhone","packageName","paymentPeriodKey","amountPaid","paymentMethod","privateNote","createdBy","status","cycleNumber","dateTimeIssued","createdAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'ACTIVE',$12,NOW(),NOW())`,
        [crypto.randomUUID(), receiptId, registrationId, row.customerName, row.customerPhone, row.packageName, periodKey, amount, method, note, payload.actorId, cycle],
      );
      const collected = await client.query('SELECT COALESCE(SUM("amountPaid"),0)::int AS total FROM "Receipt" WHERE "registrationId"=$1 AND "cycleNumber"=$2 AND "status"=\'ACTIVE\' AND "voidedAt" IS NULL', [registrationId, cycle]);
      await client.query('UPDATE "PackageRegistration" SET "isPaid"=$2,"updatedAt"=NOW() WHERE id=$1', [registrationId, Number(row.finalPriceJod) <= 0 || Number(collected.rows[0].total) >= Number(row.finalPriceJod)]);
    } else if (operation === "MARK_UNPAID") {
      const reason = clean(input.voidReason) || "Marked as unpaid from Portal app";
      if (reason.length > 500) throw new Error("Reason must be under 500 characters.");
      await client.query('UPDATE "Receipt" SET "status"=\'VOIDED\',"voidedAt"=NOW(),"voidReason"=$3 WHERE "registrationId"=$1 AND "cycleNumber"=$2 AND "status"=\'ACTIVE\' AND "voidedAt" IS NULL', [registrationId, cycle, reason]);
      await client.query('UPDATE "PackageRegistration" SET "isPaid"=false,"updatedAt"=NOW() WHERE id=$1', [registrationId]);
    } else if (operation === "SESSION_ADJUSTMENT") {
      const reason = clean(input.reason);
      if (!reason || reason.length > 1000) throw new Error("A session adjustment reason is required.");
      await client.query('INSERT INTO "SessionAdjustment" (id,"registrationId",change,reason,"createdBy","createdAt","cycleNumber") VALUES ($1,$2,1,$3,$4,NOW(),$5)', [crypto.randomUUID(), registrationId, reason, payload.actorId, cycle]);
      await client.query('UPDATE "PackageRegistration" SET "sessionsBonus"=COALESCE("sessionsBonus",0)+1,"updatedAt"=NOW() WHERE id=$1', [registrationId]);
    } else {
      const { set, values } = registrationEditData({ ...input, actorId: payload.actorId });
      values.push(registrationId);
      await client.query(`UPDATE "PackageRegistration" SET ${set.join(",")},"updatedAt"=NOW() WHERE id=$${values.length}`, values);
    }
    await client.query("COMMIT");
    committed = true;
    await syncCanonicalRegistrationById(firestore, databaseUrl, registrationId);
    await updateInbox(firestore, collection, snapshotId, { status: "SYNCED", dbImported: true, registrationId, syncNote: "Registration changes saved and mirrored." });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    await updateInbox(firestore, collection, snapshotId, committed
      ? { status: "SYNCED", dbImported: true, registrationId, syncNote: "Database saved; mirror refresh is queued." }
      : { status: "ERROR", dbImported: false, syncError: error instanceof Error ? error.message : "Registration action failed." });
  } finally {
    await client.end().catch(() => {});
  }
}

function competitionPatch(input) {
  const data = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const set = [];
  const values = [];
  const put = (column, value) => { values.push(value); set.push(`"${column}"=$${values.length}`); };
  for (const [key, column, max] of [["competitionType", "competitionType", 120], ["participantName", "participantName", 160], ["gender", "gender", 40], ["customerPhone", "customerPhone", 60], ["teamName", "teamName", 160], ["playerOne", "playerOne", 160], ["playerTwo", "playerTwo", 160], ["playerThree", "playerThree", 160], ["playerFour", "playerFour", 160], ["jerseySize", "jerseySize", 40]]) {
    if (data[key] === undefined) continue;
    const value = clean(data[key]);
    if (key === "competitionType" && !value) throw new Error("Competition type is required.");
    if (value.length > max) throw new Error(`${key} is too long.`);
    put(column, value || null);
  }
  if (data.age !== undefined) put("age", asInteger(data.age, "Age", { nullable: true, min: 1, max: 99 }));
  if (data.players !== undefined) {
    if (data.players !== null && !Array.isArray(data.players)) throw new Error("Players must be a list.");
    const players = (data.players || []).map((item) => {
      const player = item && typeof item === "object" ? item : {};
      const name = clean(player.name);
      if (!name || name.length > 160) throw new Error("Every player needs a name under 160 characters.");
      return { name, age: asInteger(player.age, "Player age", { nullable: true, min: 1, max: 99 }), jerseySize: nullable(player.jerseySize) };
    });
    put("players", players.length ? JSON.stringify(players) : null);
  }
  if (data.status !== undefined) {
    const status = clean(data.status).toUpperCase();
    if (!["NEW", "CONFIRMED", "CANCELLED", "COMPLETED"].includes(status)) throw new Error("Competition status is invalid.");
    put("status", status);
  }
  if (data.isPaid !== undefined) {
    if (typeof data.isPaid !== "boolean") throw new Error("Payment state is invalid.");
    put("isPaid", data.isPaid);
    put("paidAt", data.isPaid ? new Date() : null);
    if (!data.isPaid && data.paymentMethod === undefined) put("paymentMethod", null);
  }
  if (data.amountDue !== undefined) put("amountDue", asInteger(data.amountDue, "Amount due", { nullable: true }));
  if (data.amountPaid !== undefined) put("amountPaid", asInteger(data.amountPaid, "Amount paid", { nullable: true }));
  if (data.paymentMethod !== undefined) {
    const method = clean(data.paymentMethod).toUpperCase();
    if (method && !["CASH", "CARD", "TRANSFER", "OTHER"].includes(method)) throw new Error("Payment method is invalid.");
    put("paymentMethod", method || null);
  }
  if (!set.length) throw new Error("No competition changes were provided.");
  return { set, values };
}

async function mirrorCompetition(firestore, row) {
  const createdAt = row.createdAt ? new Date(row.createdAt) : new Date();
  const updatedAt = row.updatedAt ? new Date(row.updatedAt) : createdAt;
  const paidAt = row.paidAt ? new Date(row.paidAt) : null;
  await firestore.collection("portalCompetitionRegistrations").doc(row.id).set({
    ...row,
    players: Array.isArray(row.players) ? row.players : null,
    createdAt: require("firebase-admin").firestore.Timestamp.fromDate(createdAt),
    createdAtIso: createdAt.toISOString(),
    updatedAt: require("firebase-admin").firestore.Timestamp.fromDate(updatedAt),
    updatedAtIso: updatedAt.toISOString(),
    paidAt: paidAt ? require("firebase-admin").firestore.Timestamp.fromDate(paidAt) : null,
    paidAtIso: paidAt ? paidAt.toISOString() : null,
    deleted: false,
    syncedAt: require("firebase-admin").firestore.FieldValue.serverTimestamp(),
  }, { merge: true });
}

async function processCompetitionAction({ firestore, databaseUrl, snapshotId, payload }) {
  const collection = "portalCompetitionActionInbox";
  const actionRef = firestore.collection(collection).doc(snapshotId);
  if (payload.source !== "APP" || payload.status !== "PENDING" || !clean(payload.actorId) || !await claimInboxAction(actionRef)) return;
  const registrationId = clean(payload.registrationId);
  const operation = clean(payload.operation).toUpperCase();
  const { Client } = require("pg");
  const client = new Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
  let committed = false;
  try {
    if (!registrationId || !["UPDATE", "DELETE"].includes(operation)) throw new Error("Competition action is invalid.");
    await client.connect();
    await client.query("BEGIN");
    const found = await client.query('SELECT * FROM "CompetitionRegistration" WHERE id=$1 FOR UPDATE', [registrationId]);
    if (!found.rowCount) throw new Error("Competition registration no longer exists.");
    if (operation === "DELETE") {
      await client.query('DELETE FROM "CompetitionRegistration" WHERE id=$1', [registrationId]);
    } else {
      const { set, values } = competitionPatch(payload.data);
      values.push(registrationId);
      await client.query(`UPDATE "CompetitionRegistration" SET ${set.join(",")},"updatedAt"=NOW() WHERE id=$${values.length}`, values);
    }
    await client.query("COMMIT");
    committed = true;
    if (operation === "DELETE") {
      await firestore.collection("portalCompetitionRegistrations").doc(registrationId).set({
        id: registrationId,
        deleted: true,
        status: "DELETED",
        updatedAt: require("firebase-admin").firestore.FieldValue.serverTimestamp(),
        updatedAtIso: nowStamp(),
        syncedAt: require("firebase-admin").firestore.FieldValue.serverTimestamp(),
      }, { merge: true });
    } else {
      const updated = await client.query('SELECT * FROM "CompetitionRegistration" WHERE id=$1', [registrationId]);
      await mirrorCompetition(firestore, updated.rows[0]);
    }
    await updateInbox(firestore, collection, snapshotId, { status: "SYNCED", dbImported: true, registrationId, syncNote: "Competition changes saved and mirrored." });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    await updateInbox(firestore, collection, snapshotId, committed
      ? { status: "SYNCED", dbImported: true, registrationId, syncNote: "Database saved; mirror refresh is queued." }
      : { status: "ERROR", dbImported: false, syncError: error instanceof Error ? error.message : "Competition action failed." });
  } finally {
    await client.end().catch(() => {});
  }
}

module.exports = { processRegistrationAction, processCompetitionAction };
