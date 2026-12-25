import { count, gte } from "drizzle-orm";
import { db } from "@/db";
import { botCheckBlocksTable } from "@/db/schema";
import { postToAlertsChannel } from "@/functions/discord/postToAlertsChannel";
import { countRecentOtps } from "./otpLimits";

/** Blocks in an hour that trigger one Discord alert. */
export const BLOCK_ALERT_THRESHOLD = 10;
/** Stop saving rows past this in an hour, so a flood cannot fill the table. */
export const MAX_BLOCKS_SAVED_PER_HOUR = 500;

const HOUR_MS = 60 * 60 * 1000;

export async function countBlocksSince(since: Date): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(botCheckBlocksTable)
    .where(gte(botCheckBlocksTable.createdAt, since));
  return row?.value ?? 0;
}

/** Saves a blocked sign-up attempt and alerts once when blocks pile up. */
export async function recordBotCheckBlock(): Promise<void> {
  const blocksBefore = await countBlocksSince(new Date(Date.now() - HOUR_MS));
  if (blocksBefore >= MAX_BLOCKS_SAVED_PER_HOUR) return;

  await db.insert(botCheckBlocksTable).values({});

  // Only the block that reaches the threshold alerts, not every one after it.
  if (blocksBefore + 1 !== BLOCK_ALERT_THRESHOLD) return;

  const { lastHour: codesSent } = await countRecentOtps();
  await postToAlertsChannel({
    title: "Bot Check Is Blocking Sign-ups",
    summary: `${BLOCK_ALERT_THRESHOLD} sign-up attempts blocked in the last hour. ${codesSent} got through and were sent a code. If you expected real visitors and few got through, the bot check may be wrong. Totals are in /admin.`,
  });
}
