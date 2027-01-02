import { and, eq, gt } from "drizzle-orm";
import { db } from "../../db";
import { upcomingCollectionsTable } from "../../db/schema";
import { getUkDateString } from "../date/ukDate";
import { logError } from "../errors/logError";
import { dispatchWorkflow } from "./dispatchWorkflow";

async function hasDates(addressKey: string): Promise<boolean> {
  const [row] = await db
    .select({ id: upcomingCollectionsTable.id })
    .from(upcomingCollectionsTable)
    .where(
      and(
        eq(upcomingCollectionsTable.addressKey, addressKey),
        gt(upcomingCollectionsTable.collectionDate, getUkDateString())
      )
    )
    .limit(1);
  return Boolean(row);
}

/**
 * Starts a short sync so a new household gets its dates in minutes instead of
 * at the next daily sync. The sync finds the new addresses itself: workflow
 * inputs are public, so nothing about the person is sent. Never throws, because
 * the sign-up is saved and the daily sync picks up anyone missed.
 */
export async function syncNewSignUp(
  { userId, addressKey }: { userId: number; addressKey: string },
  {
    hasDatesFn = hasDates,
    dispatchFn = dispatchWorkflow,
  }: {
    hasDatesFn?: typeof hasDates;
    dispatchFn?: typeof dispatchWorkflow;
  } = {}
): Promise<boolean> {
  // Previews share the repository, and must not start real syncs.
  if (process.env.VERCEL_ENV !== "production") return false;
  try {
    if (await hasDatesFn(addressKey)) return false;
    const result = await dispatchFn({
      inputs: { only_new: "true" },
      timeoutMs: 4_000,
    });
    if (!result.ok) throw new Error(result.error);
    return true;
  } catch (error) {
    await logError("Could not start the sync for a new sign-up", error, {
      userId,
    });
    return false;
  }
}
