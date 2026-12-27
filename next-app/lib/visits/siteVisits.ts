import { count, desc, gte } from "drizzle-orm";
import { db } from "@/db";
import { siteVisitsTable } from "@/db/schema";
import { getDevice, type VisitSource } from "./visitSource";

/** Stop saving past this in an hour, so a flood cannot fill the table. */
export const MAX_VISITS_SAVED_PER_HOUR = 2000;

const HOUR_MS = 60 * 60 * 1000;

export async function recordVisit(
  visit: VisitSource,
  userAgent: string
): Promise<void> {
  const device = getDevice(userAgent);
  if (device === "bot") return;

  const [row] = await db
    .select({ value: count() })
    .from(siteVisitsTable)
    .where(gte(siteVisitsTable.createdAt, new Date(Date.now() - HOUR_MS)));
  if ((row?.value ?? 0) >= MAX_VISITS_SAVED_PER_HOUR) return;

  await db.insert(siteVisitsTable).values({ ...visit, device });
}

export async function countVisitsBySource(
  since: Date
): Promise<{ source: string; visits: number }[]> {
  return db
    .select({ source: siteVisitsTable.source, visits: count() })
    .from(siteVisitsTable)
    .where(gte(siteVisitsTable.createdAt, since))
    .groupBy(siteVisitsTable.source);
}

export async function getRecentVisits(limit: number) {
  return db
    .select()
    .from(siteVisitsTable)
    .orderBy(desc(siteVisitsTable.id))
    .limit(limit);
}
