/**
 * Aggregates for the public homepage stats. Counts only, never PII.
 *
 * Inputs are weekly buckets (ISO Monday, UTC, YYYY-MM-DD) as returned by
 * `date_trunc('week', ...)`. Output is a gap-free, cumulative weekly series
 * from the first active week to the week containing `now`.
 */

export interface WeeklyCount {
  week: string;
  count: number;
}

export interface WeeklyMessageCount extends WeeklyCount {
  bins: number;
}

export interface PublicStatsPoint {
  week: string;
  users: number;
  messages: number;
}

export interface PublicStats {
  totals: { users: number; messages: number; bins: number; councils: number };
  series: PublicStatsPoint[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function startOfIsoWeekUtc(d: Date): string {
  const day = d.getUTCDay(); // 0 = Sunday
  const diff = (day + 6) % 7; // days since Monday
  const monday = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) -
      diff * DAY_MS,
  );
  return monday.toISOString().slice(0, 10);
}

export function buildPublicStats(
  signups: WeeklyCount[],
  messages: WeeklyMessageCount[],
  now: Date = new Date(),
  councils: number = 0,
): PublicStats {
  const userByWeek = new Map<string, number>();
  for (const r of signups) {
    userByWeek.set(r.week, (userByWeek.get(r.week) ?? 0) + r.count);
  }
  const msgByWeek = new Map<string, number>();
  let bins = 0;
  for (const r of messages) {
    msgByWeek.set(r.week, (msgByWeek.get(r.week) ?? 0) + r.count);
    bins += r.bins;
  }

  const allWeeks = [...userByWeek.keys(), ...msgByWeek.keys()].sort();
  const series: PublicStatsPoint[] = [];
  let users = 0;
  let msgs = 0;

  if (allWeeks.length > 0) {
    const endWeek = startOfIsoWeekUtc(now);
    const last =
      allWeeks[allWeeks.length - 1] > endWeek
        ? allWeeks[allWeeks.length - 1]
        : endWeek;
    let t = Date.parse(`${allWeeks[0]}T00:00:00Z`);
    const end = Date.parse(`${last}T00:00:00Z`);
    for (; t <= end; t += 7 * DAY_MS) {
      const week = new Date(t).toISOString().slice(0, 10);
      users += userByWeek.get(week) ?? 0;
      msgs += msgByWeek.get(week) ?? 0;
      series.push({ week, users, messages: msgs });
    }
  }

  return { totals: { users, messages: msgs, bins, councils }, series };
}

/** Council count for the homepage header, or null when there is none to show. */
export function councilCountLine(councils: number): string | null {
  if (!Number.isFinite(councils) || councils < 1) return null;
  return `Live across ${councils} ${councils === 1 ? "council" : "councils"} so far.`;
}

/**
 * Keeps one leading zero baseline point right before the first live text week
 * so the messages chart avoids a long flat tail before launch.
 */
export function trimLeadingZeroMessages(
  series: PublicStatsPoint[],
): PublicStatsPoint[] {
  const firstPositiveIdx = series.findIndex((p) => p.messages > 0);
  if (firstPositiveIdx > 1) {
    return series.slice(firstPositiveIdx - 1);
  }
  return series;
}
