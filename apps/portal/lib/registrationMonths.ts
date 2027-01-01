import type { Prisma, PrismaClient } from "@prisma/client";
import {
  addRegistrationRenewalHistory,
  ensureRegistrationProfile,
  loadCurrentCycleReceiptTotals,
  setRegistrationTrackingType,
  updateRegistrationCurrentCycle,
} from "./registrationLifecycle";
import { addMonths, billingPeriodFromDate, effectiveTrackingType, isWaitingToStart } from "./registrationPeriod";

export const MONTHLY_RESET_ACTION = "MOVED_TO_HISTORY";
const DAY = 24 * 60 * 60 * 1000;

export type MonthResult = {
  id: string;
  name: string;
  outcome: "done" | "skipped" | "failed";
  reason?: string;
};

type Row = NonNullable<Awaited<ReturnType<PrismaClient["packageRegistration"]["findUnique"]>>>;
type Tx = Prisma.TransactionClient;
type Step = (tx: Tx, row: Row, cycle: { playerCode: string; currentCycle: number; trackingType: string | null }) => Promise<string | null>;

/** Runs one change for one player with the record locked, so two clicks can never count twice. */
async function change(prisma: PrismaClient, id: string, step: Step): Promise<MonthResult> {
  const found = await prisma.packageRegistration.findUnique({ where: { id } });
  if (!found) return { id, name: "", outcome: "failed", reason: "This player was not found" };
  const name = found.customerName;
  try {
    await ensureRegistrationProfile(prisma, { registrationId: id, customerName: name });
    const reason = await prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe(`SELECT "id" FROM "PackageRegistration" WHERE "id" = $1 FOR UPDATE`, id);
      const row = await tx.packageRegistration.findUniqueOrThrow({ where: { id } });
      const cycle = await ensureRegistrationProfile(tx, { registrationId: id, customerName: name });
      return step(tx, row, cycle);
    }, { maxWait: 10_000, timeout: 20_000 });
    return reason ? { id, name, outcome: "skipped", reason } : { id, name, outcome: "done" };
  } catch (error) {
    console.error("[registration-months] change failed", { id, error });
    return { id, name, outcome: "failed", reason: "It could not be saved. Try again." };
  }
}

/** Saves everything about the current cycle, then opens the next one. Receipts stay with the old cycle. */
async function archive(tx: Tx, row: Row, cycle: { playerCode: string; currentCycle: number; trackingType: string | null }, action: string) {
  const collectedJod = (await loadCurrentCycleReceiptTotals(tx, [row.id])).get(row.id) ?? 0;
  const paid = row.isPaid || (row.finalPriceJod > 0 && collectedJod >= row.finalPriceJod);
  await addRegistrationRenewalHistory(tx, {
    registrationId: row.id,
    playerCode: cycle.playerCode,
    cycleNumber: cycle.currentCycle,
    action,
    snapshot: {
      ...row,
      trackingType: cycle.trackingType,
      collectedJod,
      remainingJod: Math.max(0, row.finalPriceJod - collectedJod),
      paymentStatus: paid ? "PAID" : collectedJod > 0 ? "PARTIAL" : "UNPAID",
    },
  });
  await updateRegistrationCurrentCycle(tx, row.id, cycle.currentCycle + 1);
}

/**
 * What to do with a player whose month is still running:
 * skip = leave it, move = change its dates and keep what was paid, new = archive it and open a new unpaid month.
 */
export type RunningMonth = "skip" | "move" | "new";

/** Starts the countdown. A finished month is archived first; a running one follows options.running. */
export function startMonth(prisma: PrismaClient, id: string, options: { startsAt: Date; months: number | null; running?: RunningMonth }) {
  return change(prisma, id, async (tx, row, cycle) => {
    if (row.status === "CANCELLED") return "Cancelled";
    if (row.isFrozen) return "Frozen: unfreeze first";
    const ended = row.status !== "ACTIVE" || (row.periodEndsAt != null && row.periodEndsAt.getTime() <= Date.now());
    const isRunning = Boolean(row.cycleStartedAt) && !ended;
    if (isRunning && (options.running ?? "skip") === "skip") return "Already counting";
    // Running the same change twice must not open a second month.
    if (isRunning && row.cycleStartedAt?.toISOString().slice(0, 10) === options.startsAt.toISOString().slice(0, 10)) {
      return "Already starts on this date";
    }

    const pkg = await tx.package.findFirst({ where: { name: row.packageName }, select: { trackingType: true, durationMonths: true } });
    const byMonth = effectiveTrackingType(cycle.trackingType, pkg?.trackingType, row.sessionsLeft) === "DAYS";
    const months = Math.max(1, options.months ?? row.durationMonths ?? pkg?.durationMonths ?? 1);
    let endsAt = addMonths(options.startsAt, months);
    if (!byMonth && options.months == null && row.sessionsLeft && row.sessionsPerWeek) {
      endsAt = new Date(options.startsAt.getTime() + (Math.ceil(row.sessionsLeft / row.sessionsPerWeek) * 7 - 1) * DAY);
    }
    const renewing = Boolean(row.cycleStartedAt) && !(isRunning && options.running === "move");
    if (renewing) await archive(tx, row, cycle, "REREGISTERED");
    await tx.packageRegistration.update({
      where: { id },
      data: {
        status: "ACTIVE",
        durationMonths: months,
        periodStartsAt: options.startsAt,
        cycleStartedAt: options.startsAt,
        periodEndsAt: endsAt,
        nextPaymentDate: endsAt,
        ...billingPeriodFromDate(options.startsAt),
        ...(renewing ? { isPaid: false, sessionsUsedOverride: null, sessionsBonus: 0 } : {}),
        ...(byMonth ? { sessionsLeft: null } : {}),
      },
    });
    return null;
  });
}

/** Moves the current numbers to history and sets the player to zero. Price, package and receipts are kept. */
export function moveToHistory(prisma: PrismaClient, id: string, options: { byMonth: boolean }) {
  return change(prisma, id, async (tx, row, cycle) => {
    if (row.status === "CANCELLED") return "Cancelled";
    if (isWaitingToStart(row)) return "Already at zero";
    await archive(tx, row, cycle, MONTHLY_RESET_ACTION);
    if (options.byMonth) {
      const pkg = await tx.package.findFirst({ where: { name: row.packageName }, select: { trackingType: true } });
      await setRegistrationTrackingType(tx, id, effectiveTrackingType(null, pkg?.trackingType, 0) === "DAYS" ? null : "DAYS");
    }
    await tx.packageRegistration.update({
      where: { id },
      data: {
        isPaid: false,
        periodStartsAt: null,
        cycleStartedAt: null,
        periodEndsAt: null,
        nextPaymentDate: null,
        sessionsLeft: null,
        sessionsUsedOverride: null,
        sessionsBonus: 0,
        isFrozen: false,
        frozenAt: null,
        freezeUntilAt: null,
      },
    });
    return null;
  });
}

/** Undoes moveToHistory while the player is still at zero and nothing was paid since. */
export function putBack(prisma: PrismaClient, id: string) {
  return change(prisma, id, async (tx, row, cycle) => {
    if (!isWaitingToStart(row)) return "A new month has already started";
    const [saved] = await tx.$queryRawUnsafe<Array<{ id: string; cycleNumber: number; snapshot: Row & { trackingType: string | null } }>>(
      `SELECT "id", "cycleNumber", "snapshot" FROM "RegistrationRenewalHistory"
       WHERE "registrationId" = $1 AND "action" = $2 AND "cycleNumber" = $3
       ORDER BY "createdAt" DESC LIMIT 1`,
      id, MONTHLY_RESET_ACTION, cycle.currentCycle - 1,
    );
    if (!saved) return "Nothing to put back";
    if ((await loadCurrentCycleReceiptTotals(tx, [id])).get(id)) return "Something was already paid for the new month";
    const old = saved.snapshot;
    const date = (value: unknown) => (value ? new Date(String(value)) : null);
    await tx.packageRegistration.update({
      where: { id },
      data: {
        isPaid: old.isPaid,
        periodStartsAt: date(old.periodStartsAt),
        cycleStartedAt: date(old.cycleStartedAt),
        periodEndsAt: date(old.periodEndsAt),
        nextPaymentDate: date(old.nextPaymentDate),
        sessionsLeft: old.sessionsLeft,
        sessionsUsedOverride: old.sessionsUsedOverride,
        sessionsBonus: old.sessionsBonus,
        isFrozen: old.isFrozen,
        frozenAt: date(old.frozenAt),
        freezeUntilAt: date(old.freezeUntilAt),
      },
    });
    await setRegistrationTrackingType(tx, id, old.trackingType);
    await updateRegistrationCurrentCycle(tx, id, saved.cycleNumber);
    await tx.$executeRawUnsafe(`DELETE FROM "RegistrationRenewalHistory" WHERE "id" = $1`, saved.id);
    return null;
  });
}
