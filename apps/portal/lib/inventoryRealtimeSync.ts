import * as admin from "firebase-admin";

export type InventoryRealtimeRecordInput = {
  id: string;
  companyId?: string | null;
  name: string;
  category?: string | null;
  quantity: number;
  location?: string | null;
  status?: string | null;
  notes?: string | null;
  createdAt?: string | Date | admin.firestore.Timestamp | null;
  updatedAt?: string | Date | admin.firestore.Timestamp | null;
  deleted?: boolean | null;
};

export type MobileInventoryActionInboxEntry = {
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
  if (normalized === "LOW") return "LOW";
  if (normalized === "OUT_OF_STOCK") return "OUT_OF_STOCK";
  if (normalized === "RETIRED") return "RETIRED";
  return "AVAILABLE";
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

function serializeInventoryItem(input: InventoryRealtimeRecordInput) {
  const createdAtIso = toIsoString(input.createdAt) || new Date().toISOString();
  const updatedAtIso = toIsoString(input.updatedAt) || createdAtIso;

  return {
    id: normalizeText(input.id),
    companyId: normalizeNullableText(input.companyId),
    name: normalizeText(input.name),
    category: normalizeNullableText(input.category),
    quantity: Math.max(0, Math.round(Number(input.quantity || 0))),
    location: normalizeNullableText(input.location),
    status: normalizeStatus(input.status),
    notes: normalizeNullableText(input.notes),
    deleted: Boolean(input.deleted),
    createdAt: toTimestamp(input.createdAt),
    createdAtIso,
    updatedAt: toTimestamp(input.updatedAt),
    updatedAtIso,
    syncedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
}

export async function syncInventoryItemToFirestore(params: {
  firestore: admin.firestore.Firestore;
  item: InventoryRealtimeRecordInput;
}) {
  await params.firestore
    .collection("portalInventoryItems")
    .doc(params.item.id)
    .set(serializeInventoryItem(params.item), { merge: true });
}

export async function syncInventoryItemsToFirestore(params: {
  firestore: admin.firestore.Firestore;
  items: InventoryRealtimeRecordInput[];
}) {
  if (!params.items.length) return;

  let batch = params.firestore.batch();
  let ops = 0;
  const commits: Promise<admin.firestore.WriteResult[]>[] = [];

  for (const item of params.items) {
    batch.set(
      params.firestore.collection("portalInventoryItems").doc(item.id),
      serializeInventoryItem(item),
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

export async function markInventoryItemDeletedInFirestore(params: {
  firestore: admin.firestore.Firestore;
  itemId: string;
}) {
  await params.firestore.collection("portalInventoryItems").doc(params.itemId).set(
    {
      id: params.itemId,
      deleted: true,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAtIso: new Date().toISOString(),
      syncedAt: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
}

export async function listMobileInventoryActionInboxEntries(params: {
  firestore: admin.firestore.Firestore;
  limit?: number;
}): Promise<MobileInventoryActionInboxEntry[]> {
  const { firestore, limit = 200 } = params;
  let snapshot: admin.firestore.QuerySnapshot;
  try {
    snapshot = await firestore
      .collection("portalInventoryActionInbox")
      .orderBy("createdAt", "asc")
      .limit(limit)
      .get();
  } catch {
    snapshot = await firestore
      .collection("portalInventoryActionInbox")
      .limit(limit)
      .get();
  }

  return snapshot.docs.map((doc) => ({
    id: doc.id,
    data: (doc.data() as Record<string, unknown>) ?? {},
  }));
}

export async function updateMobileInventoryActionInboxEntry(params: {
  firestore: admin.firestore.Firestore;
  id: string;
  data: Record<string, unknown>;
}) {
  const { firestore, id, data } = params;
  await firestore.collection("portalInventoryActionInbox").doc(id).set(
    {
      ...data,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAtIso: new Date().toISOString(),
    },
    { merge: true },
  );
}
