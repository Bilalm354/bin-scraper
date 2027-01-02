import { and, eq, gte, inArray, isNull } from "drizzle-orm";
import { db } from "../../db";
import { notificationLogsTable, usersTable } from "../../db/schema";
import { postToAlertsChannel } from "../../functions/discord/postToAlertsChannel";
import { getSmsEnv } from "../env";

/** One missed text is often a phone that was off. Three is likely the number. */
export const FAILING_NUMBER_STREAK = 3;
/** Long enough for three fortnightly collections, with gaps. */
const DAYS_BACK = 120;
/** Covers the evening and morning checks, but not yesterday's morning check. */
const RECENT_CHECK_MS = 20 * 60 * 60 * 1000;

export interface SettledText {
  userId: number;
  councilSlug: string | null;
  collectionDate: string;
  deliveryStatus: string | null;
  checkedAt: Date | null;
}

export interface FailingNumber {
  userId: number;
  councilSlug: string | null;
  /** Reminders in a row, up to the latest, that did not arrive. */
  missedInARow: number;
  lastCheckedAt: Date | null;
}

/**
 * People whose latest reminders all failed to arrive. Two tries for the same
 * collection count once. Texts with no report yet say nothing either way, and
 * neither do texts we failed to send, such as when credits ran out.
 */
export function findFailingNumbers(texts: SettledText[]): FailingNumber[] {
  const byUser = new Map<number, Map<string, SettledText[]>>();
  for (const text of texts) {
    if (
      text.deliveryStatus !== "delivered" &&
      text.deliveryStatus !== "not_delivered"
    ) {
      continue;
    }
    const dates = byUser.get(text.userId) ?? new Map<string, SettledText[]>();
    dates.set(text.collectionDate, [
      ...(dates.get(text.collectionDate) ?? []),
      text,
    ]);
    byUser.set(text.userId, dates);
  }

  const failing: FailingNumber[] = [];
  for (const [userId, dates] of byUser) {
    const newestFirst = [...dates.entries()].sort(([a], [b]) =>
      b.localeCompare(a)
    );
    const arrived = newestFirst.findIndex(([, tries]) =>
      tries.some((t) => t.deliveryStatus === "delivered")
    );
    const missedInARow = arrived === -1 ? newestFirst.length : arrived;
    if (missedInARow < FAILING_NUMBER_STREAK) continue;

    const latestTries = newestFirst[0][1];
    const checks = latestTries.flatMap((t) => t.checkedAt?.getTime() ?? []);
    failing.push({
      userId,
      councilSlug: latestTries[0].councilSlug,
      missedInARow,
      lastCheckedAt: checks.length ? new Date(Math.max(...checks)) : null,
    });
  }
  return failing;
}

export async function getFailingNumbers(
  now = new Date()
): Promise<FailingNumber[]> {
  const rows = await db
    .select({
      userId: notificationLogsTable.userId,
      councilSlug: usersTable.councilSlug,
      collectionDate: notificationLogsTable.collectionDate,
      deliveryStatus: notificationLogsTable.deliveryStatus,
      checkedAt: notificationLogsTable.deliveryCheckedAt,
    })
    .from(notificationLogsTable)
    .innerJoin(usersTable, eq(notificationLogsTable.userId, usersTable.id))
    .where(
      and(
        eq(notificationLogsTable.mode, "live"),
        inArray(notificationLogsTable.deliveryStatus, [
          "delivered",
          "not_delivered",
        ]),
        gte(
          notificationLogsTable.sentAt,
          new Date(now.getTime() - DAYS_BACK * 24 * 60 * 60 * 1000)
        ),
        eq(usersTable.isActive, true),
        isNull(usersTable.unsubscribedAt)
      )
    );
  return findFailingNumbers(rows);
}

/**
 * Alerts about numbers that are probably wrong. Only names people whose latest
 * miss is new since yesterday, so it repeats per missed reminder, not per day.
 * It never pauses anyone: a person decides that in /admin.
 */
export async function alertFailingNumbers({
  now = new Date(),
  loadFn = getFailingNumbers,
  alertFn = postToAlertsChannel,
}: {
  now?: Date;
  loadFn?: typeof getFailingNumbers;
  alertFn?: typeof postToAlertsChannel;
} = {}): Promise<number> {
  if (getSmsEnv().SMS_MODE !== "live") return 0;

  const since = now.getTime() - RECENT_CHECK_MS;
  const fresh = (await loadFn(now)).filter(
    (f) => f.lastCheckedAt && f.lastCheckedAt.getTime() >= since
  );
  if (fresh.length === 0) return 0;

  await alertFn({
    title: "Phone number may be wrong",
    summary: `${fresh
      .map(
        (f) =>
          `user ${f.userId} (${f.councilSlug ?? "unknown"}): last ${f.missedInARow} reminders not delivered`
      )
      .join(", ")
      .slice(0, 900)}. Pause them in /admin to stop paying for these texts.`,
  });
  return fresh.length;
}
