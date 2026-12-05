import * as admin from "firebase-admin";

export type StaffTaskRealtimeRecordInput = {
  id: string;
  companyId?: string | null;
  title: string;
  description?: string | null;
  assignedTo?: string | null;
  dueDate?: string | Date | admin.firestore.Timestamp | null;
  status?: string | null;
  source?: string | null;
  createdAt?: string | Date | admin.firestore.Timestamp | null;
  updatedAt?: string | Date | admin.firestore.Timestamp | null;
  deleted?: boolean | null;
};

export type MobileStaffTaskInboxEntry = {
  id: string;
  data: Record<string, unknown>;
};

function normalizeText(value: unknown): string {
  return String(value ?? "").trim();
}

function normalizeNullableText(value: unknown): string | null {
  const normalized = normalizeText(value);
  return normalized || null;
}

function normalizeStatus(value: unknown): string {
  const normalized = normalizeText(value).toUpperCase();
  if (normalized === "IN_PROGRESS") return "IN_PROGRESS";
  if (normalized === "DONE") return "DONE";
  return "OPEN";
}

function normalizeSource(value: unknown): "PORTAL" | "APP" {
  return normalizeText(value).toUpperCase() === "APP" ? "APP" : "PORTAL";
}

function toTimestamp(
  value: string | Date | admin.firestore.Timestamp | null | undefined,
): admin.firestore.Timestamp | null {
  if (!value) return null;
  if (value instanceof admin.firestore.Timestamp) return value;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? null
      : admin.firestore.Timestamp.fromDate(value);
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? null
    : admin.firestore.Timestamp.fromDate(parsed);
}

function toIsoString(
  value: string | Date | admin.firestore.Timestamp | null | undefined,
): string | null {
  if (!value) return null;
  if (value instanceof admin.firestore.Timestamp) {
    return value.toDate().toISOString();
  }
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function serializeStaffTask(input: StaffTaskRealtimeRecordInput) {
  const createdAtIso = toIsoString(input.createdAt) || new Date().toISOString();
  const updatedAtIso = toIsoString(input.updatedAt) || createdAtIso;

  return {
    id: normalizeText(input.id),
    companyId: normalizeNullableText(input.companyId),
    title: normalizeText(input.title),
    description: normalizeNullableText(input.description),
    assignedTo: normalizeNullableText(input.assignedTo),
    dueDate: toTimestamp(input.dueDate),
    dueDateIso: toIsoString(input.dueDate),
    status: normalizeStatus(input.status),
    source: normalizeSource(input.source),
    deleted: Boolean(input.deleted),
    createdAt: toTimestamp(input.createdAt),
    createdAtIso,
    updatedAt: toTimestamp(input.updatedAt),
    updatedAtIso,
    syncedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
}

export async function syncStaffTaskRecordToFirestore(params: {
  firestore: admin.firestore.Firestore;
  task: StaffTaskRealtimeRecordInput;
}) {
  await params.firestore
    .collection("portalStaffTasks")
    .doc(params.task.id)
    .set(serializeStaffTask(params.task), { merge: true });
}

export async function syncStaffTaskRecordsToFirestore(params: {
  firestore: admin.firestore.Firestore;
  tasks: StaffTaskRealtimeRecordInput[];
}) {
  if (!params.tasks.length) return;

  let batch = params.firestore.batch();
  let ops = 0;
  const commits: Promise<admin.firestore.WriteResult[]>[] = [];

  for (const task of params.tasks) {
    batch.set(
      params.firestore.collection("portalStaffTasks").doc(task.id),
      serializeStaffTask(task),
      { merge: true },
    );
    ops += 1;
    if (ops === 400) {
      commits.push(batch.commit());
      batch = params.firestore.batch();
      ops = 0;
    }
  }

  if (ops > 0) commits.push(batch.commit());
  await Promise.all(commits);
}

export async function markStaffTaskDeletedInFirestore(params: {
  firestore: admin.firestore.Firestore;
  taskId: string;
}) {
  await params.firestore.collection("portalStaffTasks").doc(params.taskId).set(
    {
      id: params.taskId,
      deleted: true,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAtIso: new Date().toISOString(),
      syncedAt: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
}

export async function listMobileStaffTaskInboxEntries(params: {
  firestore: admin.firestore.Firestore;
  limit?: number;
}): Promise<MobileStaffTaskInboxEntry[]> {
  const { firestore, limit = 200 } = params;
  let snapshot: admin.firestore.QuerySnapshot;
  try {
    snapshot = await firestore
      .collection("portalStaffTaskInbox")
      .orderBy("createdAt", "asc")
      .limit(limit)
      .get();
  } catch {
    snapshot = await firestore.collection("portalStaffTaskInbox").limit(limit).get();
  }

  return snapshot.docs.map((doc) => ({
    id: doc.id,
    data: (doc.data() as Record<string, unknown>) ?? {},
  }));
}

export async function updateMobileStaffTaskInboxEntry(params: {
  firestore: admin.firestore.Firestore;
  id: string;
  data: Record<string, unknown>;
}) {
  const { firestore, id, data } = params;
  await firestore.collection("portalStaffTaskInbox").doc(id).set(
    {
      ...data,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAtIso: new Date().toISOString(),
    },
    { merge: true },
  );
}

export async function listMobileStaffTaskActionInboxEntries(params: {
  firestore: admin.firestore.Firestore;
  limit?: number;
}): Promise<MobileStaffTaskInboxEntry[]> {
  const { firestore, limit = 200 } = params;
  let snapshot: admin.firestore.QuerySnapshot;
  try {
    snapshot = await firestore
      .collection("portalStaffTaskActionInbox")
      .orderBy("createdAt", "asc")
      .limit(limit)
      .get();
  } catch {
    snapshot = await firestore
      .collection("portalStaffTaskActionInbox")
      .limit(limit)
      .get();
  }

  return snapshot.docs.map((doc) => ({
    id: doc.id,
    data: (doc.data() as Record<string, unknown>) ?? {},
  }));
}

export async function updateMobileStaffTaskActionInboxEntry(params: {
  firestore: admin.firestore.Firestore;
  id: string;
  data: Record<string, unknown>;
}) {
  const { firestore, id, data } = params;
  await firestore.collection("portalStaffTaskActionInbox").doc(id).set(
    {
      ...data,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAtIso: new Date().toISOString(),
    },
    { merge: true },
  );
}
