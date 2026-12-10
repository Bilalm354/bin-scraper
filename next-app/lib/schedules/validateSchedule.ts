import type { NormalizedCollection } from "../providers/types";
import { isNearBankHoliday, type BankHolidayEvent } from "./bankHolidays";
import { addDaysIso, parseIsoDateToUtcMs } from "./recurrenceEngine";

export interface ScheduleValidationResult {
  status: "ok" | "anomaly" | "invalid";
  reason?: string;
  validCollections: NormalizedCollection[];
  nextWeekday?: number;
}

export function validateSchedule({
  collections,
  todayStr,
  expectedWeekday,
  bankHolidays = [],
  maxDaysAhead = 35,
}: {
  collections: NormalizedCollection[];
  todayStr: string;
  expectedWeekday?: number | null;
  bankHolidays?: BankHolidayEvent[];
  maxDaysAhead?: number;
}): ScheduleValidationResult {
  if (!collections || collections.length === 0) {
    return {
      status: "invalid",
      reason: "No collections returned",
      validCollections: [],
    };
  }

  const maxDate = addDaysIso(todayStr, maxDaysAhead);
  const validCollections: NormalizedCollection[] = [];

  for (const col of collections) {
    let dateMs: number;
    try {
      dateMs = parseIsoDateToUtcMs(col.collectionDate);
    } catch {
      return {
        status: "invalid",
        reason: `Malformed collection date: ${col.collectionDate}`,
        validCollections: [],
      };
    }
    void dateMs;

    if (col.collectionDate < todayStr) {
      return {
        status: "invalid",
        reason: `Past collection date detected (${col.collectionDate} < ${todayStr})`,
        validCollections: [],
      };
    }

    const cleanBins = col.binTypes
      .map((b) => b.trim())
      .filter(Boolean);

    if (cleanBins.length === 0) {
      return {
        status: "invalid",
        reason: `Empty bin types for ${col.collectionDate}`,
        validCollections: [],
      };
    }

    for (const bin of cleanBins) {
      if (bin.length > 120 || /<[a-z!/]/i.test(bin)) {
        return {
          status: "invalid",
          reason: `Malformed bin type text on ${col.collectionDate}`,
          validCollections: [],
        };
      }
    }

    validCollections.push({
      ...col,
      binTypes: cleanBins,
    });
  }

  validCollections.sort((a, b) =>
    a.collectionDate.localeCompare(b.collectionDate)
  );

  const earliest = validCollections[0];
  if (earliest.collectionDate > maxDate) {
    return {
      status: "invalid",
      reason: `Next collection date (${earliest.collectionDate}) is more than ${maxDaysAhead} days away`,
      validCollections: [],
    };
  }

  const nextWeekday = new Date(
    parseIsoDateToUtcMs(earliest.collectionDate)
  ).getUTCDay();

  if (
    expectedWeekday !== null &&
    expectedWeekday !== undefined &&
    nextWeekday !== expectedWeekday &&
    !isNearBankHoliday(earliest.collectionDate, bankHolidays, 7)
  ) {
    return {
      status: "anomaly",
      reason: `Collection weekday drifted from ${expectedWeekday} to ${nextWeekday} on ${earliest.collectionDate} outside any UK bank holiday`,
      validCollections,
      nextWeekday,
    };
  }

  return {
    status: "ok",
    validCollections,
    nextWeekday,
  };
}
