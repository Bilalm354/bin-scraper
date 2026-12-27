import type { BankHolidayEvent } from "./bankHolidays";
import {
  diffDaysIso,
  findMatchingOverride,
  type HolidayOverrideInput,
} from "./recurrenceEngine";

export interface CouncilOverride extends HolidayOverrideInput {
  councilSlug: string;
  /** Null when the council has only given a range, or nobody has checked it. */
  verifiedAt: Date | null;
}

/** A holiday can push collections back for the rest of that week. */
const KNOCK_ON_DAYS = 5;
/** Same allowance as `getUpcomingUnverifiedHolidays`. */
const SAME_HOLIDAY_DAYS = 3;

/**
 * True when a bank holiday may have moved this collection and nobody has
 * confirmed the date, so the text must not state it as fact.
 */
export function isDateUnsure({
  date,
  binTypes,
  readFromCouncil,
  overrides,
  bankHolidays,
}: {
  date: string;
  binTypes: string[];
  /** False when we work the dates out from a pattern. */
  readFromCouncil: boolean;
  /** This council's overrides, confirmed or not. */
  overrides: CouncilOverride[];
  bankHolidays: BankHolidayEvent[];
}): boolean {
  const unconfirmed = overrides.filter((o) => !o.verifiedAt);
  if (binTypes.some((bin) => findMatchingOverride(date, bin, unconfirmed))) {
    return true;
  }

  const confirmed = overrides.filter((o) => o.verifiedAt);
  if (readFromCouncil) {
    // Some councils keep listing the usual day even when it is a bank holiday.
    return (
      bankHolidays.some((h) => h.date === date) &&
      !confirmed.some((o) => o.originalDate === date || o.revisedDate === date)
    );
  }
  return bankHolidays.some((h) => {
    const daysAfter = diffDaysIso(date, h.date);
    return (
      daysAfter >= 0 &&
      daysAfter <= KNOCK_ON_DAYS &&
      !confirmed.some(
        (o) => Math.abs(diffDaysIso(o.originalDate, h.date)) <= SAME_HOLIDAY_DAYS
      )
    );
  });
}
