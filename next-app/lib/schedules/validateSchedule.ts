import type { NormalizedCollection } from "../providers/types";
import { isNearBankHoliday, type BankHolidayEvent } from "./bankHolidays";
import { addDaysIso, parseIsoDateToUtcMs } from "./recurrenceEngine";

export interface ScheduleValidationResult {
  status: "ok" | "anomaly" | "invalid";
  reason?: string;
  validCollections: NormalizedCollection[];
  nextWeekday?: number;
  /** Collection dates (YYYY-MM-DD) that fall off the expected weekday and outside any holiday window. */
  offPatternDates?: string[];
  /** Set when the schedule is accepted but contains a one-off off-weekday date worth a warning. */
  notice?: string;
}

const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function weekdayName(day: number): string {
  return WEEKDAY_NAMES[day] ?? String(day);
}

function weekdayOf(dateStr: string): number {
  return new Date(parseIsoDateToUtcMs(dateStr)).getUTCDay();
}

/**
 * Councils commonly shift rounds for weeks around Christmas and New Year,
 * well beyond the ±7 days used for other bank holidays.
 */
export function isFestivePeriod(dateStr: string): boolean {
  const monthDay = dateStr.slice(5); // MM-DD
  return monthDay >= "12-18" || monthDay <= "01-16";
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

  const nextWeekday = weekdayOf(earliest.collectionDate);

  if (expectedWeekday === null || expectedWeekday === undefined) {
    return { status: "ok", validCollections, nextWeekday };
  }

  // A date is "off pattern" when it is on the wrong weekday and cannot be
  // explained by a bank holiday or the festive period.
  const isOffPattern = (dateStr: string) =>
    weekdayOf(dateStr) !== expectedWeekday &&
    !isFestivePeriod(dateStr) &&
    !isNearBankHoliday(dateStr, bankHolidays, 7);

  const offPatternDates = validCollections
    .map((c) => c.collectionDate)
    .filter(isOffPattern);

  if (!isOffPattern(earliest.collectionDate)) {
    return {
      status: "ok",
      validCollections,
      nextWeekday,
      ...(offPatternDates.length > 0 ? { offPatternDates } : {}),
    };
  }

  // The earliest date is on the wrong weekday. If later dates return to the
  // expected weekday, it is a one-off change by the council (e.g. a catch-up
  // collection): trust the council's dates so reminders go out on the right day.
  // A broken scraper or a permanent re-round moves every date, so that stays an anomaly.
  const laterOnPattern = validCollections
    .slice(1)
    .some((c) => weekdayOf(c.collectionDate) === expectedWeekday);

  const listedDates = offPatternDates.join(", ");

  if (laterOnPattern) {
    return {
      status: "ok",
      validCollections,
      nextWeekday,
      offPatternDates,
      notice: `One-off ${weekdayName(nextWeekday)} collection on ${earliest.collectionDate} (usual day ${weekdayName(expectedWeekday)}); later dates return to the usual day. Off-pattern dates: ${listedDates}`,
    };
  }

  return {
    status: "anomaly",
    reason: `Collection weekday drifted from ${expectedWeekday} (${weekdayName(expectedWeekday)}) to ${nextWeekday} (${weekdayName(nextWeekday)}) on ${earliest.collectionDate} outside any UK bank holiday, and no later date returns to the usual day. Dates returned: ${validCollections.map((c) => c.collectionDate).join(", ")}`,
    validCollections,
    nextWeekday,
    offPatternDates,
  };
}
