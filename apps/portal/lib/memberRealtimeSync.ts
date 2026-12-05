import * as admin from "firebase-admin";

export type MemberRealtimeRecord = {
  id: string;
  companyId: string;
  firstName: string;
  lastName: string;
  email?: string | null;
  phone?: string | null;
  status: string;
  dateOfBirth?: Date | string | null;
  guardianName?: string | null;
  guardianPhone?: string | null;
  notes?: string | null;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
};

function timestamp(value?: Date | string | null) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : admin.firestore.Timestamp.fromDate(date);
}

export async function syncMemberRecordToFirestore(
  firestore: admin.firestore.Firestore,
  member: MemberRealtimeRecord,
) {
  await firestore.collection("portalMembers").doc(member.id).set({
    id: member.id,
    companyId: member.companyId,
    firstName: member.firstName,
    lastName: member.lastName,
    name: [member.firstName, member.lastName].filter(Boolean).join(" "),
    email: member.email || null,
    phone: member.phone || null,
    status: member.status,
    dateOfBirth: timestamp(member.dateOfBirth),
    guardianName: member.guardianName || null,
    guardianPhone: member.guardianPhone || null,
    notes: member.notes || null,
    createdAt: timestamp(member.createdAt),
    updatedAt: timestamp(member.updatedAt),
    syncedAt: admin.firestore.FieldValue.serverTimestamp(),
  }, { merge: true });
}
