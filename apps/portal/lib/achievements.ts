/**
 * What a player can earn points for. The phone app shows the same list (lib/features/rewards/rewards.dart),
 * so change both together. The server always counts again from the coach's records before it gives points.
 */
export const RANKS = [
  { key: 'rank:bronze', days: 10, points: 20, name: 'Bronze rank' },
  { key: 'rank:silver', days: 25, points: 40, name: 'Silver rank' },
  { key: 'rank:gold', days: 50, points: 80, name: 'Gold rank' },
  { key: 'rank:platinum', days: 100, points: 150, name: 'Platinum rank' },
  { key: 'rank:legend', days: 200, points: 300, name: 'Legend rank' },
] as const;
export const STREAKS = [
  { key: 'streak:5', days: 5, points: 10 },
  { key: 'streak:10', days: 10, points: 25 },
  { key: 'streak:20', days: 20, points: 50 },
] as const;
export const PERFECT_MONTH = { minimum: 4, points: 20 };
export const GOAL_POINTS = 15;

export type AttendanceEntry = { day: string; status: string };

/** One result for each training day, oldest first, so a day that was saved twice counts once. */
export function trainingDays(entries: AttendanceEntry[]) {
  const days = new Map<string, 'came' | 'excused' | 'missed'>();
  for (const { day, status } of entries) {
    const result = status === 'present' || status === 'late' ? 'came' : status === 'excused' ? 'excused' : 'missed';
    const known = days.get(day);
    if (!known || result === 'came' || (result === 'excused' && known === 'missed')) days.set(day, result);
  }
  return Array.from(days, ([day, result]) => ({ day, result })).sort((a, b) => a.day.localeCompare(b.day));
}

export function progressOf(entries: AttendanceEntry[]) {
  const days = trainingDays(entries);
  let run = 0; let best = 0;
  for (const { result } of days) {
    // Telling the coach in advance neither adds to the streak nor breaks it.
    if (result === 'came') best = Math.max(best, ++run);
    else if (result === 'missed') run = 0;
  }
  return { days, attended: days.filter((day) => day.result === 'came').length, streak: run, best };
}

export function isPerfectMonth(entries: AttendanceEntry[], month: string) {
  const days = trainingDays(entries).filter((entry) => entry.day.startsWith(`${month}-`));
  return days.filter((entry) => entry.result === 'came').length >= PERFECT_MONTH.minimum && days.every((entry) => entry.result !== 'missed');
}
