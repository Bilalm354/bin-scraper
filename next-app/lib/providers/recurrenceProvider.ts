import { and, eq, isNotNull } from "drizzle-orm";
import { db } from "../../db";
import { holidayOverridesTable, recurrenceRulesTable } from "../../db/schema";
import { generateRecurrenceCollections } from "../schedules/recurrenceEngine";
import type { NormalizedCollection } from "./types";

export async function fetchRecurrenceCollections({
  addressKey,
  councilSlug,
  fromDate = new Date().toISOString().slice(0, 10),
  daysAhead = 35,
}: {
  addressKey: string;
  councilSlug: string;
  fromDate?: string;
  daysAhead?: number;
}): Promise<NormalizedCollection[]> {
  const rules = await db
    .select()
    .from(recurrenceRulesTable)
    .where(
      and(
        eq(recurrenceRulesTable.addressKey, addressKey),
        eq(recurrenceRulesTable.isActive, true)
      )
    );

  if (rules.length === 0) {
    throw new Error(
      `No active recurrence rules configured for council "${councilSlug}"`
    );
  }

  const overrides = await db
    .select()
    .from(holidayOverridesTable)
    .where(
      and(
        eq(holidayOverridesTable.councilSlug, councilSlug),
        // An unconfirmed date must not move anything. The text says it may change.
        isNotNull(holidayOverridesTable.verifiedAt)
      )
    );

  return generateRecurrenceCollections({
    rules,
    overrides,
    fromDate,
    daysAhead,
  });
}
