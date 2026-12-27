import type { BankHolidayEvent } from "./bankHolidays";
import { addDaysIso } from "./recurrenceEngine";

const DAYS_BEFORE_HOLIDAY = 3;

/**
 * Why councils that block automated checks need checking by hand today, or null.
 * Their dates come from a pattern we typed in, so nothing else catches a mistake.
 */
export function getManualCheckReason(
  todayStr: string,
  bankHolidays: BankHolidayEvent[]
): string | null {
  const soon = addDaysIso(todayStr, DAYS_BEFORE_HOLIDAY);
  const holiday = bankHolidays.find((h) => h.date === soon);
  if (holiday) return `${holiday.title} is on ${holiday.date}`;
  return todayStr.endsWith("-01") ? "Monthly check" : null;
}
