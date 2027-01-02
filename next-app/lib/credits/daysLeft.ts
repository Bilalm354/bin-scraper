import { sql } from "drizzle-orm";
import { db } from "../../db";
import { addDaysIso } from "../schedules/recurrenceEngine";
import { getUkDateString } from "../date/ukDate";

const DAYS_AHEAD = 14;
const DAYS_BACK = 28;
/** Used until there are sent texts to measure. */
const DEFAULT_SEGMENTS = 1.5;

export interface CreditUsage {
  /** Reminders due in the next 14 days, from dates councils have given us. */
  upcomingTexts: number;
  /** Live texts sent in the last 28 days, and their SMS parts. */
  sentTexts: number;
  sentSegments: number;
}

/**
 * Roughly how many days the credits will last, counting one credit for each SMS
 * part. Some councils only give the next date, so upcoming collections can be
 * too low. Taking the busier of that and recent use keeps the answer cautious.
 */
export function estimateDaysLeft(
  credits: number,
  { upcomingTexts, sentTexts, sentSegments }: CreditUsage
): number | null {
  const perText = sentTexts > 0 ? sentSegments / sentTexts : DEFAULT_SEGMENTS;
  const perDay = Math.max(
    (upcomingTexts * perText) / DAYS_AHEAD,
    sentSegments / DAYS_BACK
  );
  return perDay > 0 ? Math.floor(credits / perDay) : null;
}

export async function getDaysLeft(
  credits: number,
  now = new Date()
): Promise<number | null> {
  const today = getUkDateString(now);
  const [upcoming, sent] = await Promise.all([
    db.execute<{ texts: number }>(sql`
      select count(*)::int as texts
      from users u
      join upcoming_collections uc on uc.address_key = u.address_key
      where u.is_active and u.unsubscribed_at is null
        and uc.collection_date > ${today}
        and uc.collection_date <= ${addDaysIso(today, DAYS_AHEAD)}
    `),
    db.execute<{ texts: number; segments: number }>(sql`
      select count(*)::int as texts, coalesce(sum(segments), 0)::int as segments
      from notification_logs
      where mode = 'live' and provider_message_id is not null
        and sent_at >= ${new Date(
          now.getTime() - DAYS_BACK * 24 * 60 * 60 * 1000
        ).toISOString()}::timestamp
    `),
  ]);
  return estimateDaysLeft(credits, {
    upcomingTexts: upcoming[0]?.texts ?? 0,
    sentTexts: sent[0]?.texts ?? 0,
    sentSegments: sent[0]?.segments ?? 0,
  });
}
