const crypto = require("node:crypto");
const admin = require("firebase-admin");
const { Client } = require("pg");

function clean(value) {
  return String(value ?? "").trim();
}

function dateValue(value) {
  if (!value) return null;
  if (value && typeof value.toDate === "function") return value.toDate();
  const result = value instanceof Date ? value : new Date(value);
  return Number.isNaN(result.getTime()) ? null : result;
}

async function resolveStaffCompanyId(client, firestore, uid, profile) {
  const directCompanyId = clean(profile.companyId);
  if (directCompanyId) return directCompanyId;
  let authUser;
  try {
    authUser = await admin.auth().getUser(uid);
  } catch (_) {
    return "";
  }
  if (!authUser.email) return "";
  let result = await client.query(
    'SELECT "companyId" FROM "User" WHERE lower(email)=lower($1) AND "isActive"=true LIMIT 1',
    [authUser.email],
  );
  if (!result.rowCount) {
    result = await client.query(
      'SELECT "companyId" FROM "Coach" WHERE lower(email)=lower($1) LIMIT 1',
      [authUser.email],
    );
  }
  const companyId = clean(result.rows[0]?.companyId);
  if (companyId) {
    await firestore.collection("portalStaffCompanies").doc(uid).set({
      uid,
      companyId,
      email: authUser.email,
      syncedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
  }
  return companyId;
}

async function syncPortalStaffCompanyLinks({ firestore, databaseUrl }) {
  const client = new Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
  try {
    await client.connect();
    const profiles = await Promise.all(["coach", "admin", "staff"].map((role) =>
      firestore.collection("users").where("role", "==", role).get(),
    ));
    for (const snapshot of profiles) {
      for (const doc of snapshot.docs) {
        const profile = doc.data() || {};
        if (clean(profile.companyId)) continue;
        await resolveStaffCompanyId(client, firestore, doc.id, profile);
      }
    }
  } finally {
    await client.end().catch(() => {});
  }
}

async function resolvePortalStaffCompanyLink({ firestore, databaseUrl, uid }) {
  const profileSnapshot = await firestore.collection("users").doc(uid).get();
  const profile = profileSnapshot.data() || {};
  const role = clean(profile.role).toLowerCase();
  if (!profileSnapshot.exists || !["coach", "admin", "staff"].includes(role)) {
    throw new Error("This account does not have portal staff access.");
  }

  const client = new Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
  try {
    await client.connect();
    const companyId = await resolveStaffCompanyId(client, firestore, uid, profile);
    if (!companyId) throw new Error("This staff account is not linked to a portal company.");
    return companyId;
  } finally {
    await client.end().catch(() => {});
  }
}

async function syncClass(client, firestore, classId) {
  const result = await client.query(
    `SELECT c.id, c."companyId", c.name, c.description, c."coachId",
            coach."firstName" AS "coachFirstName", coach."lastName" AS "coachLastName",
            c."startTime", c."endTime", c.capacity, c.status,
            c."createdAt", c."updatedAt",
            COALESCE(json_agg(json_build_object(
              'enrollmentId', e.id,
              'memberId', m.id,
              'memberName', concat_ws(' ', m."firstName", m."lastName"),
              'memberEmail', m.email,
              'memberPhone', m.phone
            )) FILTER (WHERE e.id IS NOT NULL), '[]'::json) AS enrollments
       FROM "Class" c
       LEFT JOIN "Coach" coach ON coach.id = c."coachId"
       LEFT JOIN "ClassEnrollment" e ON e."classId" = c.id
       LEFT JOIN "Member" m ON m.id = e."memberId"
      WHERE c.id = $1
      GROUP BY c.id, coach."firstName", coach."lastName"`,
    [classId],
  );
  if (!result.rowCount) {
    await firestore.collection("portalClasses").doc(classId).set({
      id: classId,
      deleted: true,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAtIso: new Date().toISOString(),
      syncedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
    return;
  }
  const row = result.rows[0];
  const timestamp = (value) => value ? admin.firestore.Timestamp.fromDate(new Date(value)) : null;
  const enrollments = row.enrollments || [];
  await firestore.collection("portalClasses").doc(row.id).set({
    id: row.id,
    companyId: row.companyId,
    name: row.name,
    description: row.description,
    coachId: row.coachId,
    coachName: [row.coachFirstName, row.coachLastName].filter(Boolean).join(" ") || null,
    startTime: timestamp(row.startTime),
    startTimeIso: new Date(row.startTime).toISOString(),
    endTime: timestamp(row.endTime),
    endTimeIso: new Date(row.endTime).toISOString(),
    capacity: row.capacity,
    status: row.status,
    enrollments,
    enrolledCount: enrollments.length,
    deleted: false,
    createdAt: timestamp(row.createdAt),
    createdAtIso: new Date(row.createdAt).toISOString(),
    updatedAt: timestamp(row.updatedAt),
    updatedAtIso: new Date(row.updatedAt).toISOString(),
    syncedAt: admin.firestore.FieldValue.serverTimestamp(),
  }, { merge: true });
}

async function processClassAction({ firestore, databaseUrl, snapshotId, payload }) {
  const actionRef = firestore.collection("portalClassActionInbox").doc(snapshotId);
  const actorId = clean(payload.actorId);
  const action = clean(payload.action).toUpperCase();
  if (!actorId || payload.source !== "APP" || payload.status !== "PENDING") {
    await actionRef.update({ status: "ERROR", syncError: "Class action was invalid.", updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    return;
  }
  const actorSnap = await firestore.collection("users").doc(actorId).get();
  const actor = actorSnap.data() || {};
  if (!actorSnap.exists || !["coach", "admin", "staff"].includes(clean(actor.role))) {
    await actionRef.update({ status: "ERROR", syncError: "Staff account or company could not be verified.", updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    return;
  }

  const client = new Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
  let committed = false;
  let classId = clean(payload.classId);
  try {
    await client.connect();
    const companyId = await resolveStaffCompanyId(client, firestore, actorId, actor);
    if (!companyId) throw new Error("Staff account is not linked to a portal company.");
    await client.query("BEGIN");
    if (action === "CREATE" || action === "UPDATE") {
      const input = payload.classData || {};
      const name = clean(input.name);
      const startTime = dateValue(input.startTime);
      const endTime = dateValue(input.endTime);
      const capacity = Number(input.capacity);
      const status = clean(input.status || "SCHEDULED").toUpperCase();
      const coachId = clean(input.coachId) || null;
      if (!name || !startTime || !endTime || endTime <= startTime || !Number.isInteger(capacity) || capacity < 1 || !["SCHEDULED", "COMPLETED", "CANCELLED"].includes(status)) {
        throw new Error("Enter a valid class name, time, capacity, and status.");
      }
      if (coachId) {
        const coach = await client.query('SELECT id FROM "Coach" WHERE id = $1 AND "companyId" = $2', [coachId, companyId]);
        if (!coach.rowCount) throw new Error("The selected coach is not in this company.");
      }
      if (action === "CREATE") {
        classId = `cls_${crypto.randomBytes(15).toString("base64url")}`;
        await client.query(
          'INSERT INTO "Class" (id, "companyId", name, description, "coachId", "startTime", "endTime", capacity, status, "createdAt", "updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW(),NOW())',
          [classId, companyId, name, clean(input.description) || null, coachId, startTime, endTime, capacity, status],
        );
      } else {
        const existing = await client.query('SELECT id FROM "Class" WHERE id = $1 AND "companyId" = $2 FOR UPDATE', [classId, companyId]);
        if (!existing.rowCount) throw new Error("Class not found in this company.");
        await client.query(
          'UPDATE "Class" SET name=$3, description=$4, "coachId"=$5, "startTime"=$6, "endTime"=$7, capacity=$8, status=$9, "updatedAt"=NOW() WHERE id=$1 AND "companyId"=$2',
          [classId, companyId, name, clean(input.description) || null, coachId, startTime, endTime, capacity, status],
        );
      }
    } else if (action === "DELETE") {
      const deleted = await client.query('DELETE FROM "Class" WHERE id = $1 AND "companyId" = $2 RETURNING id', [classId, companyId]);
      if (!deleted.rowCount) throw new Error("Class not found in this company.");
    } else if (action === "ENROLL") {
      const locked = await client.query('SELECT id, capacity FROM "Class" WHERE id=$1 AND "companyId"=$2 FOR UPDATE', [classId, companyId]);
      if (!locked.rowCount) throw new Error("Class not found in this company.");
      const member = await client.query('SELECT id FROM "Member" WHERE id=$1 AND "companyId"=$2 AND status=$3', [clean(payload.memberId), companyId, "ACTIVE"]);
      if (!member.rowCount) throw new Error("Active member not found in this company.");
      const count = await client.query('SELECT count(*)::int AS count FROM "ClassEnrollment" WHERE "classId"=$1', [classId]);
      if (count.rows[0].count >= locked.rows[0].capacity) throw new Error("This class is already at capacity.");
      const inserted = await client.query('INSERT INTO "ClassEnrollment" (id, "classId", "memberId", "createdAt") VALUES ($1,$2,$3,NOW()) ON CONFLICT ("classId", "memberId") DO NOTHING RETURNING id', [`enr_${crypto.randomBytes(15).toString("base64url")}`, classId, clean(payload.memberId)]);
      if (!inserted.rowCount) throw new Error("Member is already enrolled in this class.");
    } else if (action === "UNENROLL") {
      const enrollment = await client.query('SELECT e.id, e."classId" FROM "ClassEnrollment" e JOIN "Class" c ON c.id=e."classId" WHERE e.id=$1 AND c."companyId"=$2 FOR UPDATE OF e', [clean(payload.enrollmentId), companyId]);
      if (!enrollment.rowCount) throw new Error("Class enrollment not found in this company.");
      classId = enrollment.rows[0].classId;
      await client.query('DELETE FROM "ClassEnrollment" WHERE id=$1', [clean(payload.enrollmentId)]);
    } else {
      throw new Error("Unsupported class action.");
    }
    await client.query("COMMIT");
    committed = true;
    await syncClass(client, firestore, classId);
    await actionRef.update({ status: "SYNCED", syncNote: "Class changes saved.", dbImported: true, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (committed) {
      await actionRef.update({ status: "SYNCED", syncNote: "Class saved. The mirror will refresh shortly.", dbImported: true, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
      return;
    }
    const message = error?.code === "23503"
      ? "This class has linked bookings and cannot be deleted."
      : (error instanceof Error ? error.message : "Class update failed.");
    await actionRef.update({ status: "ERROR", syncError: message, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
  } finally {
    await client.end().catch(() => {});
  }
}

async function syncPortalMembers({ firestore, databaseUrl }) {
  const client = new Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
  try {
    await client.connect();
    let cursor = "";
    while (true) {
      const result = await client.query(
        'SELECT id, "companyId", "firstName", "lastName", email, phone, status, "dateOfBirth", "guardianName", "guardianPhone", notes, "createdAt", "updatedAt" FROM "Member" WHERE id > $1 ORDER BY id LIMIT 400',
        [cursor],
      );
      if (!result.rowCount) break;
      const batch = firestore.batch();
      for (const row of result.rows) {
        batch.set(firestore.collection("portalMembers").doc(row.id), {
          id: row.id,
          companyId: row.companyId,
          firstName: row.firstName,
          lastName: row.lastName,
          name: [row.firstName, row.lastName].filter(Boolean).join(" "),
          email: row.email,
          phone: row.phone,
          status: row.status,
          dateOfBirth: row.dateOfBirth ? admin.firestore.Timestamp.fromDate(new Date(row.dateOfBirth)) : null,
          guardianName: row.guardianName,
          guardianPhone: row.guardianPhone,
          notes: row.notes,
          createdAt: row.createdAt ? admin.firestore.Timestamp.fromDate(new Date(row.createdAt)) : null,
          updatedAt: row.updatedAt ? admin.firestore.Timestamp.fromDate(new Date(row.updatedAt)) : null,
        }, { merge: true });
      }
      await batch.commit();
      cursor = result.rows[result.rows.length - 1].id;
      if (result.rowCount < 400) break;
    }
  } finally {
    await client.end().catch(() => {});
  }
}

async function processInventoryAction({ firestore, databaseUrl, snapshotId, payload }) {
  const actionRef = firestore.collection("portalInventoryActionInbox").doc(snapshotId);
  const actionDoc = await actionRef.get();
  if (!actionDoc.exists || actionDoc.data()?.status !== "PENDING") return;
  const actorId = clean(payload.actorId);
  const operation = clean(payload.operation || "ADJUST").toUpperCase();
  const itemId = clean(payload.itemId);
  const data = payload.data && typeof payload.data === "object" ? payload.data : {};
  const quantity = Number(data.quantity);
  const delta = Number(payload.quantityDelta);
  const status = clean(data.status || "AVAILABLE").toUpperCase();
  const allowedStatuses = new Set(["AVAILABLE", "LOW", "OUT_OF_STOCK", "RETIRED"]);
  // Older app builds submit quantity-only requests without an actor id. Leave
  // those queued for the portal's existing importer instead of consuming them.
  if (!actorId && !payload.operation && Number.isInteger(Number(payload.quantityDelta))) return;
  if (!actorId || payload.source !== "APP" || payload.status !== "PENDING" ||
      !["ADJUST", "CREATE", "UPDATE", "DELETE"].includes(operation) ||
      (operation === "ADJUST" && (!itemId || !Number.isInteger(delta) || delta === 0)) ||
      (operation === "DELETE" && !itemId) ||
      (!(["ADJUST", "DELETE"].includes(operation)) && (!clean(data.name) || clean(data.name).length > 160 || !Number.isInteger(quantity) || quantity < 0 || !allowedStatuses.has(status))) ||
      [data.category, data.location, data.notes].some((value) => clean(value).length > 1000)) {
    await actionRef.update({ status: "ERROR", syncError: "Enter valid inventory details.", updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    return;
  }
  const userSnap = await firestore.collection("users").doc(actorId).get();
  const user = userSnap.data() || {};
  if (!userSnap.exists || !["coach", "admin", "staff"].includes(clean(user.role))) {
    await actionRef.update({ status: "ERROR", syncError: "Staff account could not be verified.", updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    return;
  }
  const client = new Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
  let committed = false;
  try {
    await client.connect();
    const companyId = await resolveStaffCompanyId(client, firestore, actorId, user);
    if (!companyId) throw new Error("Staff account is not linked to a portal company.");
    await client.query("BEGIN");
    let row;
    if (operation === "CREATE") {
      const result = await client.query(
        'INSERT INTO "InventoryItem" (id,"companyId",name,category,quantity,location,status,notes,"createdAt","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW(),NOW()) RETURNING *',
        [`inv_${snapshotId}`, companyId, clean(data.name), clean(data.category) || null, quantity, clean(data.location) || null, status, clean(data.notes) || null],
      );
      row = result.rows[0];
    } else if (operation === "UPDATE") {
      const result = await client.query(
        'UPDATE "InventoryItem" SET name=$3,category=$4,quantity=$5,location=$6,status=$7,notes=$8,"updatedAt"=NOW() WHERE id=$1 AND "companyId"=$2 RETURNING *',
        [itemId, companyId, clean(data.name), clean(data.category) || null, quantity, clean(data.location) || null, status, clean(data.notes) || null],
      );
      if (!result.rowCount) throw new Error("Inventory item not found in this company.");
      row = result.rows[0];
    } else if (operation === "DELETE") {
      const result = await client.query('DELETE FROM "InventoryItem" WHERE id=$1 AND "companyId"=$2 RETURNING id', [itemId, companyId]);
      if (!result.rowCount) throw new Error("Inventory item not found in this company.");
      row = { id: itemId, companyId, deleted: true };
    } else {
      const locked = await client.query('SELECT * FROM "InventoryItem" WHERE id=$1 AND "companyId"=$2 FOR UPDATE', [itemId, companyId]);
      if (!locked.rowCount) throw new Error("Inventory item not found in this company.");
      const nextQuantity = Math.max(0, locked.rows[0].quantity + delta);
      const nextStatus = nextQuantity === 0 ? "OUT_OF_STOCK" : locked.rows[0].status === "OUT_OF_STOCK" ? "AVAILABLE" : locked.rows[0].status;
      const result = await client.query('UPDATE "InventoryItem" SET quantity=$3,status=$4,"updatedAt"=NOW() WHERE id=$1 AND "companyId"=$2 RETURNING *', [itemId, companyId, nextQuantity, nextStatus]);
      row = result.rows[0];
    }
    await client.query("COMMIT");
    committed = true;
    if (operation === "DELETE") {
      await firestore.collection("portalInventoryItems").doc(row.id).delete();
    } else await firestore.collection("portalInventoryItems").doc(row.id).set({
      id: row.id, companyId: row.companyId, name: row.name, category: row.category,
      quantity: row.quantity, location: row.location, status: row.status, notes: row.notes,
      createdAt: row.createdAt ? admin.firestore.Timestamp.fromDate(new Date(row.createdAt)) : null,
      updatedAt: row.updatedAt ? admin.firestore.Timestamp.fromDate(new Date(row.updatedAt)) : null,
      deleted: false, syncedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
    await actionRef.update({ status: "SYNCED", itemId: row.id, dbImported: true, syncError: null, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (committed) {
      await actionRef.update({ status: "SYNCED", dbImported: true, syncNote: "Inventory item saved. Its mirror will refresh shortly.", updatedAt: admin.firestore.FieldValue.serverTimestamp() });
      return;
    }
    await actionRef.update({ status: "ERROR", syncError: error instanceof Error ? error.message : "Inventory action failed.", updatedAt: admin.firestore.FieldValue.serverTimestamp() });
  } finally {
    await client.end().catch(() => {});
  }
}

function shopItemMirror(row) {
  return {
    id: row.id,
    companyId: row.companyId,
    name: row.name,
    category: row.category,
    description: row.description,
    imageUrl: row.imageUrl,
    pointsCost: Number(row.pointsCost || 0),
    quantityAvailable: row.quantityAvailable == null ? null : Number(row.quantityAvailable),
    status: clean(row.status || "ACTIVE").toUpperCase(),
    isFeatured: Boolean(row.isFeatured),
    redemptionNote: row.redemptionNote,
    sortOrder: Number(row.sortOrder || 0),
    source: "portal",
    createdAt: row.createdAt ? admin.firestore.Timestamp.fromDate(new Date(row.createdAt)) : null,
    createdAtIso: row.createdAt ? new Date(row.createdAt).toISOString() : null,
    updatedAt: row.updatedAt ? admin.firestore.Timestamp.fromDate(new Date(row.updatedAt)) : null,
    updatedAtIso: row.updatedAt ? new Date(row.updatedAt).toISOString() : null,
    syncedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
}

async function syncPortalShopCompany(client, firestore, companyId) {
  const result = await client.query(
    'SELECT id,"companyId",name,category,description,"imageUrl","pointsCost","quantityAvailable",status,"isFeatured","redemptionNote","sortOrder","createdAt","updatedAt" FROM "PortalShopItem" WHERE "companyId"=$1 ORDER BY "isFeatured" DESC,"sortOrder" ASC,"createdAt" DESC',
    [companyId],
  );
  const collection = firestore.collection("portalShopItems");
  const existing = await collection.where("companyId", "==", companyId).get();
  const nextIds = new Set(result.rows.map((row) => row.id));
  const writes = [];
  let batch = firestore.batch();
  let count = 0;
  for (const row of result.rows) {
    batch.set(collection.doc(row.id), shopItemMirror(row), { merge: true });
    count++;
    if (count === 400) { writes.push(batch.commit()); batch = firestore.batch(); count = 0; }
  }
  let deleted = 0;
  for (const doc of existing.docs) {
    if (nextIds.has(doc.id)) continue;
    batch.delete(doc.ref);
    count++;
    deleted++;
    if (count === 400) { writes.push(batch.commit()); batch = firestore.batch(); count = 0; }
  }
  if (count) writes.push(batch.commit());
  await Promise.all(writes);
  await firestore.collection("appMeta").doc("portalShop").set({
    lastSyncedAt: admin.firestore.FieldValue.serverTimestamp(),
    companyId,
    itemCount: result.rows.length,
    activeCount: result.rows.filter((row) => clean(row.status || "ACTIVE").toUpperCase() === "ACTIVE").length,
    featuredCount: result.rows.filter((row) => Boolean(row.isFeatured)).length,
  }, { merge: true });
  return { synced: result.rows.length, deleted };
}

async function syncPortalShopItems({ firestore, databaseUrl }) {
  const client = new Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
  try {
    await client.connect();
    await client.query(`CREATE TABLE IF NOT EXISTS "PortalShopItem" (
      "id" TEXT PRIMARY KEY,
      "companyId" TEXT NOT NULL REFERENCES "Company"("id") ON DELETE CASCADE,
      "name" TEXT NOT NULL,
      "category" TEXT NULL,
      "description" TEXT NULL,
      "imageUrl" TEXT NULL,
      "pointsCost" INTEGER NOT NULL CHECK ("pointsCost" > 0),
      "quantityAvailable" INTEGER NULL CHECK ("quantityAvailable" >= 0),
      "status" TEXT NOT NULL DEFAULT 'ACTIVE',
      "isFeatured" BOOLEAN NOT NULL DEFAULT false,
      "redemptionNote" TEXT NULL,
      "sortOrder" INTEGER NOT NULL DEFAULT 0,
      "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    const companies = await client.query('SELECT id FROM "Company" ORDER BY id');
    for (const company of companies.rows) await syncPortalShopCompany(client, firestore, company.id);
  } finally {
    await client.end().catch(() => {});
  }
}

async function processShopAction({ firestore, databaseUrl, snapshotId, payload }) {
  const actionRef = firestore.collection("portalShopActionInbox").doc(snapshotId);
  const actionDoc = await actionRef.get();
  if (!actionDoc.exists || actionDoc.data()?.status !== "PENDING") return;
  const actorId = clean(payload.actorId);
  const operation = clean(payload.operation).toUpperCase();
  const itemId = clean(payload.itemId);
  const data = payload.data && typeof payload.data === "object" ? payload.data : {};
  const name = clean(data.name);
  const category = clean(data.category) || null;
  const description = clean(data.description) || null;
  const imageUrl = clean(data.imageUrl) || null;
  const pointsCost = Number(data.pointsCost);
  const quantityAvailable = data.quantityAvailable == null ? null : Number(data.quantityAvailable);
  const status = clean(data.status || "ACTIVE").toUpperCase();
  const sortOrder = Number(data.sortOrder ?? 0);
  if (!actorId || payload.source !== "APP" || payload.status !== "PENDING" ||
      !["CREATE", "UPDATE", "DELETE", "SYNC"].includes(operation) ||
      (["UPDATE", "DELETE"].includes(operation) && !itemId) ||
      (["CREATE", "UPDATE"].includes(operation) &&
        (!name || name.length > 160 ||
         (category && category.length > 160) || (description && description.length > 2000) ||
         (imageUrl && imageUrl.length > 2048) || (imageUrl && !/^https:\/\//i.test(imageUrl)) ||
         !Number.isInteger(pointsCost) || pointsCost <= 0 ||
         (quantityAvailable != null && (!Number.isInteger(quantityAvailable) || quantityAvailable < 0)) ||
         !["ACTIVE", "SOLD_OUT", "HIDDEN"].includes(status) ||
         typeof data.isFeatured !== "boolean" || clean(data.redemptionNote).length > 2000 ||
         !Number.isInteger(sortOrder) || sortOrder < 0))) {
    await actionRef.update({ status: "ERROR", syncError: "Enter valid shop item details.", updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    return;
  }
  const userSnap = await firestore.collection("users").doc(actorId).get();
  const user = userSnap.data() || {};
  if (!userSnap.exists || !["coach", "admin", "staff"].includes(clean(user.role))) {
    await actionRef.update({ status: "ERROR", syncError: "Staff account could not be verified.", updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    return;
  }
  const client = new Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
  let committed = false;
  try {
    await client.connect();
    const companyId = await resolveStaffCompanyId(client, firestore, actorId, user);
    if (!companyId) throw new Error("Staff account is not linked to a portal company.");
    await client.query(`CREATE TABLE IF NOT EXISTS "PortalShopItem" (
      "id" TEXT PRIMARY KEY,
      "companyId" TEXT NOT NULL REFERENCES "Company"("id") ON DELETE CASCADE,
      "name" TEXT NOT NULL,
      "category" TEXT NULL,
      "description" TEXT NULL,
      "imageUrl" TEXT NULL,
      "pointsCost" INTEGER NOT NULL CHECK ("pointsCost" > 0),
      "quantityAvailable" INTEGER NULL CHECK ("quantityAvailable" >= 0),
      "status" TEXT NOT NULL DEFAULT 'ACTIVE',
      "isFeatured" BOOLEAN NOT NULL DEFAULT false,
      "redemptionNote" TEXT NULL,
      "sortOrder" INTEGER NOT NULL DEFAULT 0,
      "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    await client.query("BEGIN");
    let row;
    if (operation === "CREATE") {
      const result = await client.query(
        'INSERT INTO "PortalShopItem" (id,"companyId",name,category,description,"imageUrl","pointsCost","quantityAvailable",status,"isFeatured","redemptionNote","sortOrder","createdAt","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,NOW(),NOW()) RETURNING *',
        [`shop_${snapshotId}`, companyId, name, category, description, imageUrl, pointsCost, quantityAvailable, status, data.isFeatured, clean(data.redemptionNote) || null, sortOrder],
      );
      row = result.rows[0];
    } else if (operation === "UPDATE") {
      const result = await client.query(
        'UPDATE "PortalShopItem" SET name=$3,category=$4,description=$5,"imageUrl"=$6,"pointsCost"=$7,"quantityAvailable"=$8,status=$9,"isFeatured"=$10,"redemptionNote"=$11,"sortOrder"=$12,"updatedAt"=NOW() WHERE id=$1 AND "companyId"=$2 RETURNING *',
        [itemId, companyId, name, category, description, imageUrl, pointsCost, quantityAvailable, status, data.isFeatured, clean(data.redemptionNote) || null, sortOrder],
      );
      if (!result.rowCount) throw new Error("Shop item not found in this company.");
      row = result.rows[0];
    } else if (operation === "DELETE") {
      const result = await client.query('DELETE FROM "PortalShopItem" WHERE id=$1 AND "companyId"=$2 RETURNING id', [itemId, companyId]);
      if (!result.rowCount) throw new Error("Shop item not found in this company.");
      row = { id: itemId, companyId };
    }
    await client.query("COMMIT");
    committed = true;
    if (operation === "SYNC") {
      const result = await syncPortalShopCompany(client, firestore, companyId);
      await actionRef.update({ status: "SYNCED", dbImported: true, result, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    } else if (operation === "DELETE") {
      await firestore.collection("portalShopItems").doc(row.id).delete();
      await actionRef.update({ status: "SYNCED", itemId: row.id, dbImported: true, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    } else {
      await firestore.collection("portalShopItems").doc(row.id).set(shopItemMirror(row), { merge: true });
      await actionRef.update({ status: "SYNCED", itemId: row.id, dbImported: true, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    }
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (committed) {
      await actionRef.update({ status: "SYNCED", dbImported: true, syncNote: "Shop data saved. The catalog mirror will refresh shortly.", updatedAt: admin.firestore.FieldValue.serverTimestamp() });
      return;
    }
    await actionRef.update({ status: "ERROR", syncError: error instanceof Error ? error.message : "Shop action failed.", updatedAt: admin.firestore.FieldValue.serverTimestamp() });
  } finally {
    await client.end().catch(() => {});
  }
}

async function processMemberAction({ firestore, databaseUrl, snapshotId, payload }) {
  const actionRef = firestore.collection("portalMemberActionInbox").doc(snapshotId);
  const currentAction = await actionRef.get();
  if (!currentAction.exists || currentAction.data()?.status !== "PENDING") return;
  const actorId = clean(payload.actorId);
  const operation = clean(payload.operation).toUpperCase();
  const data = payload.data && typeof payload.data === "object" ? payload.data : {};
  const allowedStatuses = new Set(["ACTIVE", "INACTIVE", "FROZEN", "EXPIRED"]);
  const firstName = clean(data.firstName);
  const lastName = clean(data.lastName);
  const email = clean(data.email) || null;
  const phone = clean(data.phone) || null;
  const guardianName = clean(data.guardianName) || null;
  const guardianPhone = clean(data.guardianPhone) || null;
  const notes = clean(data.notes) || null;
  const dateOfBirth = dateValue(data.dateOfBirth);
  const status = clean(data.status || "ACTIVE").toUpperCase();
  if (!actorId || payload.source !== "APP" || payload.status !== "PENDING" || !["CREATE", "UPDATE"].includes(operation) ||
      !firstName || !lastName || firstName.length > 100 || lastName.length > 100 ||
      (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) ||
      (phone && phone.length > 50) || (guardianName && guardianName.length > 160) ||
      (guardianPhone && guardianPhone.length > 50) || (notes && notes.length > 5000) ||
      !allowedStatuses.has(status) || (data.dateOfBirth && !dateOfBirth)) {
    await actionRef.update({ status: "ERROR", syncError: "Enter valid member details.", updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    return;
  }
  const profileSnap = await firestore.collection("users").doc(actorId).get();
  const profile = profileSnap.data() || {};
  if (!profileSnap.exists || !["coach", "admin", "staff"].includes(clean(profile.role))) {
    await actionRef.update({ status: "ERROR", syncError: "Staff account could not be verified.", updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    return;
  }
  const client = new Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
  let committed = false;
  try {
    await client.connect();
    const companyId = await resolveStaffCompanyId(client, firestore, actorId, profile);
    if (!companyId) throw new Error("Staff account is not linked to a portal company.");
    await client.query("BEGIN");
    const id = clean(payload.memberId);
    let row;
    if (operation === "CREATE") {
      if (id) throw new Error("New member request was invalid.");
      const created = await client.query(
        'INSERT INTO "Member" (id,"companyId","firstName","lastName",email,phone,status,"dateOfBirth","guardianName","guardianPhone",notes,"createdAt","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW(),NOW()) ON CONFLICT (id) DO UPDATE SET "firstName"=EXCLUDED."firstName", "lastName"=EXCLUDED."lastName", email=EXCLUDED.email, phone=EXCLUDED.phone, status=EXCLUDED.status, "dateOfBirth"=EXCLUDED."dateOfBirth", "guardianName"=EXCLUDED."guardianName", "guardianPhone"=EXCLUDED."guardianPhone", notes=EXCLUDED.notes, "updatedAt"=NOW() WHERE "Member"."companyId"=EXCLUDED."companyId" RETURNING id,"companyId","firstName","lastName",email,phone,status,"dateOfBirth","guardianName","guardianPhone",notes,"createdAt","updatedAt"',
        [`mem_${snapshotId}`, companyId, firstName, lastName, email, phone, status, dateOfBirth, guardianName, guardianPhone, notes],
      );
      row = created.rows[0];
    } else {
      if (!id) throw new Error("Member id is required.");
      const updated = await client.query(
        'UPDATE "Member" SET "firstName"=$3,"lastName"=$4,email=$5,phone=$6,status=$7,"dateOfBirth"=$8,"guardianName"=$9,"guardianPhone"=$10,notes=$11,"updatedAt"=NOW() WHERE id=$1 AND "companyId"=$2 RETURNING id,"companyId","firstName","lastName",email,phone,status,"dateOfBirth","guardianName","guardianPhone",notes,"createdAt","updatedAt"',
        [id, companyId, firstName, lastName, email, phone, status, dateOfBirth, guardianName, guardianPhone, notes],
      );
      if (!updated.rowCount) throw new Error("Member not found in this company.");
      row = updated.rows[0];
    }
    await client.query("COMMIT");
    committed = true;
    await firestore.collection("portalMembers").doc(row.id).set({
      ...row,
      name: [row.firstName, row.lastName].filter(Boolean).join(" "),
      dateOfBirth: row.dateOfBirth ? admin.firestore.Timestamp.fromDate(new Date(row.dateOfBirth)) : null,
      createdAt: row.createdAt ? admin.firestore.Timestamp.fromDate(new Date(row.createdAt)) : null,
      updatedAt: row.updatedAt ? admin.firestore.Timestamp.fromDate(new Date(row.updatedAt)) : null,
      syncedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
    await actionRef.update({ status: "SYNCED", memberId: row.id, dbImported: true, syncNote: "Member saved.", updatedAt: admin.firestore.FieldValue.serverTimestamp() });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (committed) {
      await actionRef.update({ status: "SYNCED", dbImported: true, syncNote: "Member saved. Its mirror will refresh shortly.", updatedAt: admin.firestore.FieldValue.serverTimestamp() });
      return;
    }
    const message = error?.code === "23505" ? "A member with that unique detail already exists." : (error instanceof Error ? error.message : "Member update failed.");
    await actionRef.update({ status: "ERROR", syncError: message, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
  } finally {
    await client.end().catch(() => {});
  }
}

async function syncPortalCoaches({ firestore, databaseUrl }) {
  const client = new Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
  try {
    await client.connect();
    let cursor = "";
    while (true) {
      const result = await client.query(
        'SELECT id, "companyId", "firstName", "lastName", email, phone, specialty, bio, status, "updatedAt" FROM "Coach" WHERE id > $1 ORDER BY id LIMIT 400',
        [cursor],
      );
      if (!result.rowCount) break;
      const batch = firestore.batch();
      for (const row of result.rows) {
        batch.set(firestore.collection("portalCoaches").doc(row.id), {
          id: row.id,
          companyId: row.companyId,
          firstName: row.firstName,
          lastName: row.lastName,
          name: [row.firstName, row.lastName].filter(Boolean).join(" "),
          email: row.email,
          phone: row.phone,
          specialty: row.specialty,
          bio: row.bio,
          status: row.status,
          isActive: row.status === "ACTIVE",
          updatedAt: row.updatedAt ? admin.firestore.Timestamp.fromDate(new Date(row.updatedAt)) : null,
        }, { merge: true });
      }
      await batch.commit();
      cursor = result.rows[result.rows.length - 1].id;
      if (result.rowCount < 400) break;
    }
  } finally {
    await client.end().catch(() => {});
  }
}

async function syncPortalClasses({ firestore, databaseUrl }) {
  const client = new Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
  try {
    await client.connect();
    let cursor = "";
    while (true) {
      const result = await client.query('SELECT id FROM "Class" WHERE id > $1 ORDER BY id LIMIT 100', [cursor]);
      if (!result.rowCount) break;
      for (const row of result.rows) await syncClass(client, firestore, row.id);
      cursor = result.rows[result.rows.length - 1].id;
      if (result.rowCount < 100) break;
    }
  } finally {
    await client.end().catch(() => {});
  }
}

const FINANCE_TABLES = {
  "budget-categories": ['SELECT * FROM "BudgetCategory" WHERE "companyId"=$1 ORDER BY "order", name', (r) => r.id],
  "budget-entries": ['SELECT b.*, row_to_json(c) AS category FROM "BudgetEntry" b LEFT JOIN "BudgetCategory" c ON c.id=b."categoryId" WHERE b."companyId"=$1 ORDER BY b."periodStart" DESC, b."createdAt" DESC', (r) => r.id],
  invoices: ['SELECT * FROM "Invoice" WHERE "companyId"=$1 ORDER BY "issuedAt" DESC, "createdAt" DESC', (r) => r.id],
  "cash-flow": ['SELECT f.*, CASE WHEN i.id IS NULL THEN NULL ELSE json_build_object(\'id\',i.id,\'number\',i.number) END AS "relatedInvoice" FROM "CashFlowEntry" f LEFT JOIN "Invoice" i ON i.id=f."relatedInvoiceId" WHERE f."companyId"=$1 ORDER BY f.date DESC, f."createdAt" DESC', (r) => r.id],
  "cash-book-categories": ['SELECT * FROM "CashBookCategory" WHERE "companyId"=$1 ORDER BY type, name', (r) => r.id],
  "cash-book-transactions": ['SELECT * FROM "CashBookTransaction" WHERE "companyId"=$1 ORDER BY date DESC, "createdAt" DESC', (r) => r.id],
  "petty-cash": ['SELECT * FROM "PettyCashTransaction" WHERE "companyId"=$1 ORDER BY date DESC, "createdAt" DESC', (r) => r.id],
};

async function syncFinanceResource(client, firestore, companyId, resource) {
  const definition = FINANCE_TABLES[resource];
  if (!definition) return;
  const result = await client.query(definition[0], [companyId]);
  const rows = result.rows;
  const existing = await firestore.collection("portalFinanceRows").where("resource", "==", resource).get();
  const ids = new Set(rows.map(definition[1]));
  let batch = firestore.batch();
  let ops = 0;
  for (const doc of existing.docs.filter((snapshot) => clean(snapshot.data().companyId) === companyId)) {
    if (!ids.has(doc.id.slice(`${resource}_`.length))) {
      batch.delete(doc.ref);
      if (++ops === 400) { await batch.commit(); batch = firestore.batch(); ops = 0; }
    }
  }
  for (const row of rows) {
    const id = definition[1](row);
    batch.set(firestore.collection("portalFinanceRows").doc(`${resource}_${id}`), {
      id,
      companyId,
      resource,
      data: { ...row, id },
      syncedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
    if (++ops === 400) { await batch.commit(); batch = firestore.batch(); ops = 0; }
  }
  if (ops) await batch.commit();
}

async function syncPortalFinance({ firestore, databaseUrl }) {
  const client = new Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
  try {
    await client.connect();
    const companies = await client.query('SELECT id FROM "Company" WHERE status=$1', ["ACTIVE"]);
    for (const { id } of companies.rows) {
      for (const resource of Object.keys(FINANCE_TABLES)) await syncFinanceResource(client, firestore, id, resource);
    }
  } finally {
    await client.end().catch(() => {});
  }
}

async function syncPortalDashboardStats({ firestore, databaseUrl }) {
  const client = new Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
  try {
    await client.connect();
    const result = await client.query(`
      SELECT c.id AS "companyId",
        (SELECT COUNT(*)::int FROM "Member" m WHERE m."companyId"=c.id) AS "totalMembers",
        (SELECT COUNT(*)::int FROM "Coach" co WHERE co."companyId"=c.id AND co.status='ACTIVE') AS "activeCoaches",
        (SELECT COUNT(*)::int FROM "Class" cl WHERE cl."companyId"=c.id AND cl.status='SCHEDULED') AS "activeClasses",
        (SELECT COUNT(*)::int FROM "Subscription" s WHERE s."companyId"=c.id AND s.status='ACTIVE') AS "activeSubscriptions",
        (SELECT COUNT(*)::int FROM "Booking" b WHERE b."companyId"=c.id AND b.status='PENDING') AS "pendingBookings",
        (SELECT COUNT(*)::int FROM "Invoice" i WHERE i."companyId"=c.id AND i.status IN ('DRAFT','SENT','OVERDUE')) AS "pendingInvoices",
        (SELECT COUNT(*)::int FROM "StaffTask" t WHERE t."companyId"=c.id AND t.status IN ('OPEN','IN_PROGRESS')) AS "openTasks",
        (SELECT COUNT(*)::int FROM "InventoryItem" inv WHERE inv."companyId"=c.id AND inv.status IN ('LOW','OUT_OF_STOCK')) AS "lowInventory"
      FROM "Company" c
      WHERE c.status='ACTIVE'
      ORDER BY c.id
    `);
    for (const stats of result.rows) {
      await firestore.collection("portalDashboardStats").doc(stats.companyId).set({
        ...stats,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAtIso: new Date().toISOString(),
        source: "portal",
      }, { merge: true });
    }
  } finally {
    await client.end().catch(() => {});
  }
}

async function processFinanceAction({ firestore, databaseUrl, snapshotId, payload }) {
  const actionRef = firestore.collection("portalFinanceActionInbox").doc(snapshotId);
  const actorId = clean(payload.actorId);
  const resource = clean(payload.resource);
  const operation = clean(payload.operation).toUpperCase();
  const allowed = new Set(Object.keys(FINANCE_TABLES));
  if (!actorId || !allowed.has(resource) || !["CREATE", "UPDATE", "DELETE"].includes(operation) || payload.source !== "APP" || payload.status !== "PENDING") {
    await actionRef.update({ status: "ERROR", syncError: "Finance action was invalid.", updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    return;
  }
  const userSnap = await firestore.collection("users").doc(actorId).get();
  const user = userSnap.data() || {};
  if (!userSnap.exists || !["coach", "admin", "staff"].includes(clean(user.role))) {
    await actionRef.update({ status: "ERROR", syncError: "Staff account could not be verified.", updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    return;
  }
  const client = new Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
  let committed = false;
  try {
    await client.connect();
    const companyId = await resolveStaffCompanyId(client, firestore, actorId, user);
    if (!companyId) throw new Error("Staff account is not linked to a portal company.");
    const data = payload.data || {};
    const id = clean(payload.rowId);
    await client.query(operation === "CREATE" && resource === "petty-cash" ? "BEGIN ISOLATION LEVEL SERIALIZABLE" : "BEGIN");
    if (resource === "invoices" && operation === "CREATE") {
      const currency = clean(data.currency).toUpperCase() || "JOD";
      const requestedStatus = clean(data.status).toUpperCase() || "DRAFT";
      const validStatuses = new Set(["DRAFT", "SENT", "PAID", "OVERDUE", "CANCELLED", "PARTIALLY_PAID"]);
      const issuedAt = dateValue(data.issuedAt) || new Date();
      const dueDate = dateValue(data.dueDate);
      const clientName = clean(data.clientName);
      const clientEmail = clean(data.clientEmail) || null;
      const title = clean(data.title || data.descriptionText || data.description);
      const paymentMethod = clean(data.paymentMethod).toUpperCase() || "CARD";
      const invoiceSource = clean(data.invoiceSource).toLowerCase() === "company" ? "company" : "member";
      const lineItems = (Array.isArray(data.lineItems) ? data.lineItems : []).map((item) => {
        const description = clean(item?.description);
        const quantity = Number(item?.quantity);
        const unitPrice = Math.round(Number(item?.unitPrice));
        const lineTotal = Math.round(Number(item?.lineTotal ?? quantity * unitPrice));
        if (!description || !Number.isFinite(quantity) || quantity <= 0 ||
            !Number.isSafeInteger(unitPrice) || unitPrice < 0 ||
            !Number.isSafeInteger(lineTotal) || lineTotal < 0) {
          throw new Error("Each invoice line needs a description, positive quantity, and valid price.");
        }
        return { description, quantity, unitPrice, lineTotal };
      });
      if (!lineItems.length) throw new Error("Add at least one invoice line item.");
      const subtotal = Math.round(lineItems.reduce((sum, item) => sum + item.lineTotal, 0));
      const tax = data.tax == null || data.tax === "" ? null : Math.round(Number(data.tax));
      const discount = data.discount == null || data.discount === "" ? null : Math.round(Number(data.discount));
      if ((tax != null && (!Number.isSafeInteger(tax) || tax < 0)) ||
          (discount != null && (!Number.isSafeInteger(discount) || discount < 0))) {
        throw new Error("Tax and discount must be zero or greater.");
      }
      const amount = Math.round(Number(data.amount ?? (subtotal + (tax || 0) - (discount || 0))));
      const amountPaid = Math.round(Number(data.amountPaid || 0));
      if (amount !== subtotal + (tax || 0) - (discount || 0) || amount <= 0) {
        throw new Error("Invoice total must equal line items plus tax minus discount.");
      }
      if (!Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(amountPaid) || amountPaid < 0 || amountPaid > amount) {
        throw new Error("Invoice amount must be positive and paid amount must be between zero and the total.");
      }
      if (!clientName || !title) throw new Error("Client name and invoice title are required.");
      if (!validStatuses.has(requestedStatus)) throw new Error("Invoice status is invalid.");
      if (!["JOD", "USD", "EUR"].includes(currency)) throw new Error("Choose JOD, USD, or EUR.");
      if (dueDate && dueDate < issuedAt) throw new Error("Due date must be on or after the issue date.");
      if (!["CARD", "CASH"].includes(paymentMethod)) throw new Error("Choose a valid payment method.");

      const metadata = {
        descriptionText: title,
        paymentMethod,
        invoiceSource,
        ...(clean(data.studentFullName) ? { studentFullName: clean(data.studentFullName) } : {}),
        ...(data.studentAge != null && Number.isFinite(Number(data.studentAge)) ? { studentAge: Math.round(Number(data.studentAge)) } : {}),
        ...(clean(data.guardianName) ? { guardianName: clean(data.guardianName) } : {}),
        ...(clean(data.emergencyPhone) ? { emergencyPhone: clean(data.emergencyPhone) } : {}),
        ...(clean(data.membershipId) ? { membershipId: clean(data.membershipId) } : {}),
        ...(clean(data.programName) ? { programName: clean(data.programName) } : {}),
        ...(clean(data.coachName) ? { coachName: clean(data.coachName) } : {}),
        ...(clean(data.branch) ? { branch: clean(data.branch) } : {}),
        ...(dateValue(data.trainingPeriodStart) ? { trainingPeriodStart: dateValue(data.trainingPeriodStart).toISOString() } : {}),
        ...(dateValue(data.trainingPeriodEnd) ? { trainingPeriodEnd: dateValue(data.trainingPeriodEnd).toISOString() } : {}),
        ...(data.sessionsPerWeek != null && Number.isFinite(Number(data.sessionsPerWeek)) ? { sessionsPerWeek: Number(data.sessionsPerWeek) } : {}),
        ...(data.totalSessions != null && Number.isFinite(Number(data.totalSessions)) ? { totalSessions: Number(data.totalSessions) } : {}),
        ...(clean(data.bankName) ? { bankName: clean(data.bankName) } : {}),
        ...(clean(data.accountName) ? { accountName: clean(data.accountName) } : {}),
        ...(clean(data.iban) ? { iban: clean(data.iban) } : {}),
        ...(clean(data.swift) ? { swift: clean(data.swift) } : {}),
        ...(typeof data.cashAccepted === "boolean" ? { cashAccepted: data.cashAccepted } : {}),
        ...(Array.isArray(data.installments) && data.installments.length ? { installments: data.installments } : {}),
      };
      const year = issuedAt.getFullYear();
      const prefix = `INV-${year}-`;
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1)::bigint)", [`portal-invoice-number-${year}`]);
      const latest = await client.query(
        'SELECT number FROM "Invoice" WHERE number LIKE $1 AND number ~ $2 ORDER BY substring(number from \'([0-9]+)$\')::bigint DESC LIMIT 1',
        [`${prefix}%`, `^INV-${year}-[0-9]+$`],
      );
      const latestMatch = String(latest.rows[0]?.number || "").match(/^INV-\d{4}-(\d+)$/);
      const number = `${prefix}${String(latestMatch ? Number(latestMatch[1]) + 1 : 1).padStart(4, "0")}`;
      const id = `inv_${snapshotId}`;
      const status = amountPaid >= amount ? "PAID" : amountPaid > 0 ? "PARTIALLY_PAID" : requestedStatus;
      await client.query(
        `INSERT INTO "Invoice" (
          id, "companyId", number, amount, "amountPaid", currency, status,
          "issuedAt", "dueDate", "paidAt", description, "companyName",
          "companyAddress", "companyEmail", "companyPhone", "clientName",
          "clientEmail", "clientAddress", "lineItems", subtotal, tax,
          discount, notes, note, "pdfPath", "createdAt", "updatedAt"
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,
          $19::jsonb,$20,$21,$22,$23,$24,$25,NOW(),NOW()
        ) ON CONFLICT (id) DO NOTHING`,
        [id, companyId, number, amount, amountPaid, currency, status, issuedAt,
          dueDate, status === "PAID" ? issuedAt : null, JSON.stringify(metadata),
          clean(data.companyName) || "Infinity Sporty", clean(data.companyAddress) || null,
          clean(data.companyEmail) || null, clean(data.companyPhone) || null,
          clientName, clientEmail, clean(data.clientAddress) || null,
          JSON.stringify(lineItems), subtotal, tax, discount,
          clean(data.notes) || null, clean(data.note) || null,
          `/api/portal/invoices/${id}/pdf`],
      );
    } else if (resource === "invoices" && operation === "UPDATE") {
      if (clean(data.status).toUpperCase() !== "PAID") throw new Error("Only marking an invoice as paid is available here.");
      const updated = await client.query('UPDATE "Invoice" SET status=$3, "paidAt"=$4, "updatedAt"=NOW() WHERE id=$1 AND "companyId"=$2 RETURNING id', [id, companyId, "PAID", dateValue(data.paidAt) || new Date()]);
      if (!updated.rowCount) throw new Error("Invoice not found in this company.");
    } else if (resource === "invoices" && operation === "DELETE") {
      const deleted = await client.query('DELETE FROM "Invoice" WHERE id=$1 AND "companyId"=$2 RETURNING id', [id, companyId]);
      if (!deleted.rowCount) throw new Error("Invoice not found in this company.");
    } else if (operation === "CREATE" && resource === "budget-entries") {
      const categoryId = clean(data.categoryId);
      const category = await client.query('SELECT id FROM "BudgetCategory" WHERE id=$1 AND "companyId"=$2', [categoryId, companyId]);
      const start = dateValue(data.periodStart);
      const end = dateValue(data.periodEnd);
      const planned = Number(data.plannedAmount);
      const actual = Number(data.actualAmount || 0);
      if (!category.rowCount || !start || !end || end < start || !Number.isInteger(planned) || planned < 0 || !Number.isInteger(actual) || actual < 0) throw new Error("Enter a valid budget category, period, and amounts.");
      await client.query('INSERT INTO "BudgetEntry" (id,"companyId","categoryId","periodStart","periodEnd","plannedAmount","actualAmount",currency,notes,"createdAt","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW(),NOW())', [`bgt_${crypto.randomBytes(15).toString("base64url")}`, companyId, categoryId, start, end, planned, actual, clean(data.currency) || "JOD", clean(data.notes) || null]);
    } else if (operation === "CREATE" && resource === "cash-flow") {
      const date = dateValue(data.date); const amount = Number(data.amount); const type = clean(data.type).toUpperCase();
      const invoiceId = clean(data.relatedInvoiceId) || null;
      if (!date || !Number.isInteger(amount) || amount < 0 || !["INFLOW", "OUTFLOW"].includes(type)) throw new Error("Enter a valid cash flow type, date, and amount.");
      if (invoiceId) { const invoice = await client.query('SELECT id FROM "Invoice" WHERE id=$1 AND "companyId"=$2', [invoiceId, companyId]); if (!invoice.rowCount) throw new Error("Related invoice not found in this company."); }
      await client.query('INSERT INTO "CashFlowEntry" (id,"companyId",date,type,category,amount,currency,"relatedInvoiceId",description,"createdAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW())', [`cfl_${crypto.randomBytes(15).toString("base64url")}`, companyId, date, type, clean(data.category) || null, amount, clean(data.currency) || "JOD", invoiceId, clean(data.description) || null]);
    } else if (operation === "CREATE" && resource === "cash-book-transactions") {
      const date = dateValue(data.date); const amount = Number(data.amount); const type = clean(data.type).toUpperCase();
      const categoryId = clean(data.categoryId) || null;
      if (!date || !Number.isInteger(amount) || amount <= 0 || !["INCOME", "EXPENSE"].includes(type)) throw new Error("Enter a valid cash book type, date, and amount.");
      let categoryName = clean(data.categoryName);
      if (categoryId) { const category = await client.query('SELECT name FROM "CashBookCategory" WHERE id=$1 AND "companyId"=$2 AND type=$3', [categoryId, companyId, type]); if (!category.rowCount) throw new Error("Cash book category not found in this company."); categoryName = category.rows[0].name; }
      if (!categoryName) throw new Error("Cash book category is required.");
      await client.query('INSERT INTO "CashBookTransaction" (id,"companyId",type,"categoryId","categoryName",amount,note,date,"attachmentUrl","attachmentName","attachmentType","attachmentSize","createdAt","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NULL,NULL,NULL,NULL,NOW(),NOW())', [`cbt_${crypto.randomBytes(15).toString("base64url")}`, companyId, type, categoryId, categoryName, amount, clean(data.note) || null, date]);
    } else if (operation === "CREATE" && resource === "petty-cash") {
      const date = dateValue(data.date); const amount = Number(data.amount); const type = clean(data.type).toUpperCase(); const item = clean(data.item);
      if (!date || !Number.isInteger(amount) || amount <= 0 || !item || !["ISSUE", "REPLENISH"].includes(type)) throw new Error("Enter a valid petty cash item, date, type, and amount.");
      const newId = `pc_${crypto.randomBytes(15).toString("base64url")}`;
      await client.query('INSERT INTO "PettyCashTransaction" (id,"companyId",date,item,staff,amount,currency,type,"balanceAfter",reference,description,"createdAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,$9,$10,NOW())', [newId, companyId, date, item, clean(data.staff) || null, amount, clean(data.currency) || "JOD", type, clean(data.reference) || null, clean(data.description) || null]);
      const ledger = await client.query('SELECT id,amount,type FROM "PettyCashTransaction" WHERE "companyId"=$1 ORDER BY date,"createdAt",id FOR UPDATE', [companyId]);
      let balance = 0;
      for (const row of ledger.rows) {
        balance += row.type === "REPLENISH" ? row.amount : -row.amount;
        if (balance < 0) throw new Error("This dated petty cash issue would make the ledger balance negative.");
        await client.query('UPDATE "PettyCashTransaction" SET "balanceAfter"=$2 WHERE id=$1', [row.id, balance]);
      }
    } else {
      throw new Error("This finance change is not supported in the mobile app.");
    }
    await client.query("COMMIT");
    committed = true;
    await syncFinanceResource(client, firestore, companyId, resource);
    await actionRef.update({ status: "SYNCED", syncNote: "Finance changes saved.", dbImported: true, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (committed) {
      await actionRef.update({ status: "SYNCED", syncNote: "Finance record saved. The mirror will refresh shortly.", dbImported: true, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
      return;
    }
    const message = error?.code === "23503" ? "This record is linked to other portal data and cannot be deleted." : (error instanceof Error ? error.message : "Finance update failed.");
    await actionRef.update({ status: "ERROR", syncError: message, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
  } finally {
    await client.end().catch(() => {});
  }
}

module.exports = { processClassAction, processMemberAction, processInventoryAction, processShopAction, syncPortalShopItems, syncPortalMembers, syncPortalCoaches, syncPortalClasses, processFinanceAction, syncPortalFinance, syncPortalDashboardStats, syncPortalStaffCompanyLinks, resolvePortalStaffCompanyLink };
