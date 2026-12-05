import * as admin from "firebase-admin";

export type DashboardStatsInput = {
  companyId?: string | null;
  totalMembers: number;
  activeCoaches: number;
  activeClasses: number;
  activeSubscriptions: number;
  pendingBookings: number;
  pendingInvoices: number;
  openTasks: number;
  lowInventory: number;
};

export async function syncDashboardStatsToFirestore(params: {
  firestore: admin.firestore.Firestore;
  stats: DashboardStatsInput;
}) {
  const { firestore, stats } = params;
  await firestore.collection("portalDashboardStats").doc("current").set(
    {
      companyId: stats.companyId ?? null,
      totalMembers: Math.max(0, Math.round(stats.totalMembers)),
      activeCoaches: Math.max(0, Math.round(stats.activeCoaches)),
      activeClasses: Math.max(0, Math.round(stats.activeClasses)),
      activeSubscriptions: Math.max(0, Math.round(stats.activeSubscriptions)),
      pendingBookings: Math.max(0, Math.round(stats.pendingBookings)),
      pendingInvoices: Math.max(0, Math.round(stats.pendingInvoices)),
      openTasks: Math.max(0, Math.round(stats.openTasks)),
      lowInventory: Math.max(0, Math.round(stats.lowInventory)),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAtIso: new Date().toISOString(),
      source: "portal",
    },
    { merge: true },
  );
}
