import * as admin from "firebase-admin";

export type ClassRealtimeEnrollmentInput = {
  enrollmentId?: string;
  memberId: string;
  memberName: string;
  memberEmail?: string | null;
  memberPhone?: string | null;
};

export type ClassRealtimeRecordInput = {
  id: string;
  companyId?: string | null;
  name: string;
  description?: string | null;
  coachId?: string | null;
  coachName?: string | null;
  startTime: string | Date | admin.firestore.Timestamp;
  endTime: string | Date | admin.firestore.Timestamp;
  capacity: number;
  status?: string | null;
  enrollments?: ClassRealtimeEnrollmentInput[];
  createdAt?: string | Date | admin.firestore.Timestamp | null;
  updatedAt?: string | Date | admin.firestore.Timestamp | null;
  deleted?: boolean | null;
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
  if (normalized === "COMPLETED") return "COMPLETED";
  if (normalized === "CANCELLED") return "CANCELLED";
  return "SCHEDULED";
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

function serializeClass(input: ClassRealtimeRecordInput) {
  const createdAtIso = toIsoString(input.createdAt) || new Date().toISOString();
  const updatedAtIso = toIsoString(input.updatedAt) || createdAtIso;
  const enrollments = (input.enrollments || []).map((entry) => ({
    enrollmentId: normalizeNullableText(entry.enrollmentId),
    memberId: normalizeText(entry.memberId),
    memberName: normalizeText(entry.memberName),
    memberEmail: normalizeNullableText(entry.memberEmail),
    memberPhone: normalizeNullableText(entry.memberPhone),
  }));

  return {
    id: normalizeText(input.id),
    companyId: normalizeNullableText(input.companyId),
    name: normalizeText(input.name),
    description: normalizeNullableText(input.description),
    coachId: normalizeNullableText(input.coachId),
    coachName: normalizeNullableText(input.coachName),
    startTime: toTimestamp(input.startTime),
    startTimeIso: toIsoString(input.startTime),
    endTime: toTimestamp(input.endTime),
    endTimeIso: toIsoString(input.endTime),
    capacity: Math.max(0, Math.round(Number(input.capacity || 0))),
    status: normalizeStatus(input.status),
    enrollments,
    enrolledCount: enrollments.length,
    deleted: Boolean(input.deleted),
    createdAt: toTimestamp(input.createdAt),
    createdAtIso,
    updatedAt: toTimestamp(input.updatedAt),
    updatedAtIso,
    syncedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
}

export async function syncClassRecordToFirestore(params: {
  firestore: admin.firestore.Firestore;
  classRecord: ClassRealtimeRecordInput;
}) {
  await params.firestore
    .collection("portalClasses")
    .doc(params.classRecord.id)
    .set(serializeClass(params.classRecord), { merge: true });
}

export async function syncClassRecordsToFirestore(params: {
  firestore: admin.firestore.Firestore;
  classes: ClassRealtimeRecordInput[];
}) {
  if (!params.classes.length) return;

  let batch = params.firestore.batch();
  let ops = 0;
  const commits: Promise<admin.firestore.WriteResult[]>[] = [];

  for (const classRecord of params.classes) {
    batch.set(
      params.firestore.collection("portalClasses").doc(classRecord.id),
      serializeClass(classRecord),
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

export async function markClassDeletedInFirestore(params: {
  firestore: admin.firestore.Firestore;
  classId: string;
}) {
  await params.firestore.collection("portalClasses").doc(params.classId).set(
    {
      id: params.classId,
      deleted: true,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAtIso: new Date().toISOString(),
      syncedAt: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
}
