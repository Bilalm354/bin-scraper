import { and, eq, gte } from "drizzle-orm";
import { db } from "../../db";
import { notificationLogsTable, usersTable } from "../../db/schema";
import { postToAlertsChannel } from "../../functions/discord/postToAlertsChannel";
import { getSmsCredits } from "../../functions/smsBalance";
import { getDaysLeft } from "../credits/daysLeft";
import { getUkDateString, getUkWeekday } from "../date/ukDate";
import { getSmsEnv } from "../env";

const MONDAY = 1;

export interface WeekRow {
  userId: number;
  councilSlug: string | null;
  collectionDate: string;
  status: string;
  deliveryStatus: string | null;
}

export interface WeekCounts {
  due: number;
  delivered: number;
  waiting: number;
  missed: Array<{ userId: number; councilSlug: string | null }>;
}

/**
 * Counts reminders, not attempts: a text that failed and then arrived on the
 * second try was delivered, not missed.
 */
export function countWeek(rows: WeekRow[]): WeekCounts {
  const reminders = new Map<string, WeekRow[]>();
  for (const row of rows) {
    const key = `${row.userId}:${row.collectionDate}`;
    reminders.set(key, [...(reminders.get(key) ?? []), row]);
  }

  const counts: WeekCounts = {
    due: reminders.size,
    delivered: 0,
    waiting: 0,
    missed: [],
  };
  for (const attempts of reminders.values()) {
    if (attempts.some((a) => a.deliveryStatus === "delivered")) {
      counts.delivered += 1;
    } else if (
      attempts.some(
        (a) => a.status !== "failed" && a.deliveryStatus !== "not_delivered"
      )
    ) {
      counts.waiting += 1;
    } else {
      const { userId, councilSlug } = attempts[0];
      counts.missed.push({ userId, councilSlug });
    }
  }
  return counts;
}

async function loadWeek(since: Date): Promise<WeekRow[]> {
  return db
    .select({
      userId: notificationLogsTable.userId,
      councilSlug: usersTable.councilSlug,
      collectionDate: notificationLogsTable.collectionDate,
      status: notificationLogsTable.status,
      deliveryStatus: notificationLogsTable.deliveryStatus,
    })
    .from(notificationLogsTable)
    .innerJoin(usersTable, eq(notificationLogsTable.userId, usersTable.id))
    .where(
      and(
        eq(notificationLogsTable.mode, "live"),
        gte(notificationLogsTable.sentAt, since)
      )
    );
}

async function describeCredits(now: Date): Promise<string> {
  const credits = await getSmsCredits().catch(() => null);
  if (credits === null) return "Could not read";
  const days = await getDaysLeft(credits, now).catch(() => null);
  return days === null ? String(credits) : `${credits} (about ${days} days)`;
}

/** On Mondays, posts the last seven days to Discord. Returns null otherwise. */
export async function postWeeklySummary({
  now = new Date(),
  loadRows = loadWeek,
  creditsText = describeCredits,
  postFn = postToAlertsChannel,
}: {
  now?: Date;
  loadRows?: typeof loadWeek;
  creditsText?: typeof describeCredits;
  postFn?: typeof postToAlertsChannel;
} = {}): Promise<WeekCounts | null> {
  if (getSmsEnv().SMS_MODE !== "live") return null;
  if (getUkWeekday(getUkDateString(now)) !== MONDAY) return null;

  const [rows, credits] = await Promise.all([
    loadRows(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)),
    creditsText(now),
  ]);
  const week = countWeek(rows);
  await postFn({
    kind: "info",
    title: "Weekly summary",
    summary:
      week.missed.length === 0
        ? "No reminders were missed in the last 7 days."
        : `Missed: ${week.missed
            .map((m) => `user ${m.userId} (${m.councilSlug ?? "unknown"})`)
            .join(", ")
            .slice(0, 900)}.`,
    fields: [
      { name: "Reminders due", value: String(week.due), inline: true },
      { name: "Delivered", value: String(week.delivered), inline: true },
      { name: "Missed", value: String(week.missed.length), inline: true },
      { name: "Sent, no report yet", value: String(week.waiting), inline: true },
      { name: "SMS credits left", value: credits, inline: true },
    ],
  });
  return week;
}
