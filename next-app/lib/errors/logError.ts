import { desc, gte, lt } from "drizzle-orm";
import { db } from "../../db";
import { appErrorsTable } from "../../db/schema";
import { redactText } from "./redactText";

/** Stop saving past this in an hour, so a flood cannot fill the table. */
export const MAX_ERRORS_SAVED_PER_HOUR = 200;
/** The privacy page promises this. */
export const ERROR_RETENTION_DAYS = 30;

const HOUR_MS = 60 * 60 * 1000;

/**
 * Logs an error and saves a redacted copy, because Vercel only keeps logs for
 * an hour. Await it: work left running after a response may never finish.
 * Never throws.
 */
export async function logError(
  msg: string,
  error: unknown,
  context: { userId?: number; [key: string]: unknown } = {}
): Promise<void> {
  const text = error instanceof Error ? error.message : String(error);
  console.error({ msg, ...context, error: text });

  // Previews may point at the production database.
  if (!process.env.DATABASE_URL || process.env.VERCEL_ENV === "preview") return;

  try {
    const saved = await db.$count(
      appErrorsTable,
      gte(appErrorsTable.createdAt, new Date(Date.now() - HOUR_MS))
    );
    if (saved >= MAX_ERRORS_SAVED_PER_HOUR) return;
    await db.insert(appErrorsTable).values({
      message: redactText(msg),
      detail: redactText(text),
      userId: context.userId ?? null,
    });
  } catch {
    // The database may be what failed. The console still has the error.
  }
}

export async function getRecentErrors(limit: number) {
  return db
    .select()
    .from(appErrorsTable)
    .orderBy(desc(appErrorsTable.createdAt), desc(appErrorsTable.id))
    .limit(limit);
}

export async function deleteOldErrors(now = new Date()): Promise<void> {
  await db
    .delete(appErrorsTable)
    .where(
      lt(
        appErrorsTable.createdAt,
        new Date(now.getTime() - ERROR_RETENTION_DAYS * 24 * HOUR_MS)
      )
    );
}
