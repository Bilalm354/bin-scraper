import {
  mergeSameDayCollections,
  type NormalizedCollection,
} from "../providers/types";
import type { BankHolidayEvent } from "./bankHolidays";
import {
  findMatchingOverride,
  parseIsoDateToUtcMs,
  type HolidayOverrideInput,
} from "./recurrenceEngine";

export interface AppliedOverrides {
  collections: NormalizedCollection[];
  /** Original dates that no longer have any collection, so cached rows for them must go. */
  movedFrom: string[];
}

/**
 * Applies the council's published holiday changes to dates it returned itself.
 *
 * Some councils (Leicester) keep listing the usual day over Christmas. Others
 * (West Suffolk) already return the revised day, and shifting that again would
 * be wrong. So a date only moves while it is still on the address's usual
 * weekday. When the usual weekday is unknown, it only moves off a bank holiday.
 */
export function applyHolidayOverrides({
  collections,
  overrides,
  expectedWeekday,
  bankHolidays = [],
  todayStr,
}: {
  collections: NormalizedCollection[];
  overrides: HolidayOverrideInput[];
  expectedWeekday?: number | null;
  bankHolidays?: BankHolidayEvent[];
  todayStr: string;
}): AppliedOverrides {
  const source = collections[0]?.source;
  if (!source || overrides.length === 0) {
    return { collections, movedFrom: [] };
  }

  const moved = new Set<string>();
  const items: Array<{ collectionDate: string; binType: string }> = [];

  for (const col of collections) {
    const isUnadjusted =
      expectedWeekday === null || expectedWeekday === undefined
        ? bankHolidays.some((h) => h.date === col.collectionDate)
        : new Date(parseIsoDateToUtcMs(col.collectionDate)).getUTCDay() ===
          expectedWeekday;

    for (const binType of col.binTypes) {
      const override = isUnadjusted
        ? findMatchingOverride(col.collectionDate, binType, overrides)
        : undefined;
      const collectionDate = override?.revisedDate ?? col.collectionDate;
      if (collectionDate !== col.collectionDate) {
        moved.add(col.collectionDate);
      }
      if (collectionDate >= todayStr) {
        items.push({ collectionDate, binType });
      }
    }
  }

  const result = mergeSameDayCollections(items, source);
  const remaining = new Set(result.map((c) => c.collectionDate));
  return {
    collections: result,
    movedFrom: Array.from(moved).filter((d) => !remaining.has(d)),
  };
}

/** Bank holidays a schedule still lands on with nobody having confirmed them. */
export function findUnconfirmedHolidayDates({
  collections,
  overrides,
  bankHolidays,
}: {
  collections: NormalizedCollection[];
  overrides: HolidayOverrideInput[];
  bankHolidays: BankHolidayEvent[];
}): BankHolidayEvent[] {
  return bankHolidays.filter(
    (h) =>
      collections.some((c) => c.collectionDate === h.date) &&
      !overrides.some((o) => o.originalDate === h.date || o.revisedDate === h.date)
  );
}
