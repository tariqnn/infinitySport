/** How a player's time is counted: by month (stored as DAYS), by sessions, or both. */
export type TrackingType = "DAYS" | "SESSIONS" | "BOTH";

export function parseTrackingType(value: unknown): TrackingType | null {
  const raw = String(value ?? "").trim().toUpperCase();
  if (raw === "MONTHLY" || raw === "DAYS") return "DAYS";
  if (raw === "SESSIONS" || raw === "BOTH") return raw;
  return null;
}

/** The player's own choice wins, then the package's. Old records without either are read from their session count. */
export function effectiveTrackingType(
  own: unknown,
  ofPackage: unknown,
  sessionsLeft?: number | null,
): TrackingType {
  return (
    parseTrackingType(own) ??
    parseTrackingType(ofPackage) ??
    (sessionsLeft != null ? "SESSIONS" : "DAYS")
  );
}

/** Adds months and stays inside the month: January 31 plus one month is February 28, not March 3. */
export function addMonths(date: Date, months: number): Date {
  const next = new Date(date);
  const day = next.getUTCDate();
  next.setUTCMonth(next.getUTCMonth() + Math.max(1, Math.round(months || 1)));
  if (next.getUTCDate() !== day) next.setUTCDate(0);
  return next;
}

/** Moved to history and set to zero, and no new month has been started yet. */
export function isWaitingToStart(row: {
  cycleStartedAt?: unknown;
  periodStartsAt?: unknown;
  periodEndsAt?: unknown;
}): boolean {
  return !row.cycleStartedAt && !row.periodStartsAt && !row.periodEndsAt;
}

export function billingPeriodFromDate(date: Date): { billingPeriodKey: string; priceLockedUntil: Date } {
  const year = date.getFullYear();
  const month = date.getMonth();
  return {
    billingPeriodKey: `${year}-${String(month + 1).padStart(2, "0")}`,
    priceLockedUntil: new Date(year, month + 1, 0, 23, 59, 59, 999),
  };
}
