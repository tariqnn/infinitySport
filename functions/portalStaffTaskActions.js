const { Pool } = require("pg");
const admin = require("firebase-admin");

let pool;

function clean(value) {
  return String(value ?? "").trim();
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
      console.error("[portal-staff-task-actions] postgres pool error", error);
    });
  }
  return pool;
}

function dateValue(value) {
  if (value == null || value === "") return null;
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new Error("Enter a valid task due date.");
  return parsed;
}

function mirrorTask(firestore, row) {
  const dueDate = row.dueDate ? admin.firestore.Timestamp.fromDate(new Date(row.dueDate)) : null;
  const createdAt = admin.firestore.Timestamp.fromDate(new Date(row.createdAt));
  const updatedAt = admin.firestore.Timestamp.fromDate(new Date(row.updatedAt));
  return firestore.collection("portalStaffTasks").doc(row.id).set({
    id: row.id,
    companyId: row.companyId,
    title: row.title,
    description: row.description,
    assignedTo: row.assignedTo,
    dueDate,
    dueDateIso: row.dueDate ? new Date(row.dueDate).toISOString() : null,
    status: row.status,
    source: "APP",
    deleted: false,
    createdAt,
    createdAtIso: new Date(row.createdAt).toISOString(),
    updatedAt,
    updatedAtIso: new Date(row.updatedAt).toISOString(),
    syncedAt: admin.firestore.FieldValue.serverTimestamp(),
  }, { merge: true });
}

async function createStaffTask({ databaseUrl, firestore, companyId, input, requestId: rawRequestId }) {
  const title = clean(input.title);
  const description = clean(input.description) || null;
  const assignedTo = clean(input.assignedTo) || null;
  const dueDate = dateValue(input.dueDate);
  if (!title || title.length > 200) throw new Error("Task title is required and must be 200 characters or fewer.");
  if (description && description.length > 2000) throw new Error("Description must be 2,000 characters or fewer.");
  if (assignedTo && assignedTo.length > 200) throw new Error("Assignee must be 200 characters or fewer.");
  if (!companyId) throw new Error("This staff account is not linked to a portal company.");
  const requestId = clean(rawRequestId);
  if (!/^[A-Za-z0-9_-]{12,64}$/.test(requestId)) throw new Error("Task request id is invalid.");

  const id = `task_${requestId}`;
  const client = await getPool(databaseUrl).connect();
  try {
    await client.query(
      `INSERT INTO "StaffTask" (id, "companyId", title, description, "assignedTo", "dueDate", status, "createdAt", "updatedAt")
       VALUES ($1,$2,$3,$4,$5,$6,'OPEN',NOW(),NOW()) ON CONFLICT (id) DO NOTHING`,
      [id, companyId, title, description, assignedTo, dueDate],
    );
    const result = await client.query(
      `SELECT id, "companyId", title, description, "assignedTo", "dueDate", status, "createdAt", "updatedAt"
       FROM "StaffTask" WHERE id=$1 AND "companyId"=$2`,
      [id, companyId],
    );
    if (!result.rowCount) throw new Error("Task request id already belongs to another company.");
    await mirrorTask(firestore, result.rows[0]);
    return { id, status: result.rows[0].status };
  } finally {
    client.release();
  }
}

async function updateStaffTaskStatus({ databaseUrl, firestore, companyId, taskId: rawTaskId, status: rawStatus }) {
  const taskId = clean(rawTaskId);
  const status = clean(rawStatus).toUpperCase();
  if (!taskId || taskId.length > 120) throw new Error("Task id is invalid.");
  if (!new Set(["OPEN", "IN_PROGRESS", "DONE"]).has(status)) throw new Error("Task status is invalid.");
  if (!companyId) throw new Error("This staff account is not linked to a portal company.");

  const client = await getPool(databaseUrl).connect();
  try {
    const result = await client.query(
      `UPDATE "StaffTask" SET status=$3, "updatedAt"=NOW()
       WHERE id=$1 AND "companyId"=$2
       RETURNING id, "companyId", title, description, "assignedTo", "dueDate", status, "createdAt", "updatedAt"`,
      [taskId, companyId, status],
    );
    if (!result.rowCount) throw new Error("Task not found in this company.");
    await mirrorTask(firestore, result.rows[0]);
    return { id: taskId, status };
  } finally {
    client.release();
  }
}

async function deleteStaffTask({ databaseUrl, firestore, companyId, taskId: rawTaskId }) {
  const taskId = clean(rawTaskId);
  if (!taskId || taskId.length > 120) throw new Error("Task id is invalid.");
  if (!companyId) throw new Error("This staff account is not linked to a portal company.");
  const client = await getPool(databaseUrl).connect();
  try {
    const result = await client.query(
      `DELETE FROM "StaffTask" WHERE id=$1 AND "companyId"=$2 RETURNING id`,
      [taskId, companyId],
    );
    if (!result.rowCount) throw new Error("Task not found in this company.");
    await firestore.collection("portalStaffTasks").doc(taskId).set({
      id: taskId,
      companyId,
      deleted: true,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAtIso: new Date().toISOString(),
      syncedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
    return { id: taskId, deleted: true };
  } finally {
    client.release();
  }
}

module.exports = { createStaffTask, updateStaffTaskStatus, deleteStaffTask };
