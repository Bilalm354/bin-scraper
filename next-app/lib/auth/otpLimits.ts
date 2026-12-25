import { count, gte } from "drizzle-orm";
import { db } from "@/db";
import { smsVerificationsTable } from "@/db/schema";

export const MAX_OTPS_PER_PHONE_PER_HOUR = 3;
// Every code is a paid text. The hourly limit leaves room for a busy spell; the
// daily one caps what a bot that gets past the bot check could cost.
export const MAX_GLOBAL_OTPS_PER_HOUR = 100;
export const MAX_GLOBAL_OTPS_PER_DAY = 300;

const HOUR_MS = 60 * 60 * 1000;

/** Sign-up codes sent to everyone in the last hour and the last 24 hours. */
export async function countRecentOtps(
  now: number = Date.now()
): Promise<{ lastHour: number; lastDay: number }> {
  const [hourRow] = await db
    .select({ value: count() })
    .from(smsVerificationsTable)
    .where(gte(smsVerificationsTable.createdAt, new Date(now - HOUR_MS)));
  const [dayRow] = await db
    .select({ value: count() })
    .from(smsVerificationsTable)
    .where(gte(smsVerificationsTable.createdAt, new Date(now - 24 * HOUR_MS)));
  return { lastHour: hourRow?.value ?? 0, lastDay: dayRow?.value ?? 0 };
}
