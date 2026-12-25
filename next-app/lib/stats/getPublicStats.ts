import { sql } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { db } from "@/db";
import {
  buildPublicStats,
  type PublicStats,
  type WeeklyCount,
  type WeeklyMessageCount,
} from "./publicStats";

/**
 * Loads aggregate counts for the public homepage. Only counts leave the
 * database. Messages are live, successfully sent reminders. Bins are the bin
 * types in each reminder's collection (1 if the collection row is gone).
 * Councils are those with at least one active, subscribed household.
 */
async function loadPublicStats(): Promise<PublicStats> {
  const [signups, messages, councilsRes] = await Promise.all([
    db.execute<{ week: string; count: number }>(sql`
        select to_char(date_trunc('week', created_at), 'YYYY-MM-DD') as week,
               count(*)::int as count
        from users
        group by 1
      `),
    db.execute<{ week: string; count: number; bins: number }>(sql`
        select to_char(date_trunc('week', nl.sent_at), 'YYYY-MM-DD') as week,
               count(*)::int as count,
               coalesce(sum(coalesce(nl.bin_count, array_length(uc.bin_types, 1), 1)), 0)::int as bins
        from notification_logs nl
        join users u on u.id = nl.user_id
        left join upcoming_collections uc
          on uc.address_key = u.address_key
         and uc.collection_date = nl.collection_date
        where nl.mode = 'live' and nl.status = 'sent'
        group by 1
      `),
    db.execute<{ count: number }>(sql`
        select count(distinct council_slug)::int as count
        from users
        where is_active and unsubscribed_at is null
          and council_slug is not null and trim(council_slug) <> ''
      `),
  ]);
  const councils = Number(
    (councilsRes[0] as { count: number } | undefined)?.count ?? 0,
  );
  return buildPublicStats(
    [...signups] as WeeklyCount[],
    [...messages] as WeeklyMessageCount[],
    new Date(),
    councils,
  );
}

const cachedLoad = unstable_cache(loadPublicStats, ["public-stats-v3"], {
  revalidate: 3600,
});

/** Returns null on failure so the homepage still renders; failures are not cached. */
export async function getPublicStats(): Promise<PublicStats | null> {
  try {
    return await cachedLoad();
  } catch (error) {
    console.error(
      "[public-stats] failed to load:",
      error instanceof Error ? error.message : String(error),
    );
    return null;
  }
}
