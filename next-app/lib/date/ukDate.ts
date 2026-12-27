import { addDaysIso, parseIsoDateToUtcMs } from "../schedules/recurrenceEngine";

const UK_TIMEZONE = "Europe/London";

export const SHORT_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/**
 * Returns the current UK calendar date (YYYY-MM-DD) in Europe/London (GMT/BST aware).
 */
export function getUkDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: UK_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Returns tomorrow's UK calendar date (YYYY-MM-DD) in Europe/London.
 */
export function getUkTomorrowDateString(date: Date = new Date()): string {
  return addDaysIso(getUkDateString(date), 1);
}

/**
 * Formats an ISO YYYY-MM-DD date string as "Mon 14 Dec".
 */
export function formatUkShortDate(dateStr: string): string {
  const ms = parseIsoDateToUtcMs(dateStr);
  const d = new Date(ms);
  const weekday = SHORT_WEEKDAYS[d.getUTCDay()];
  const day = d.getUTCDate();
  const month = SHORT_MONTHS[d.getUTCMonth()];
  return `${weekday} ${day} ${month}`;
}

/**
 * Returns weekday index (0 = Sunday .. 6 = Saturday) for an ISO YYYY-MM-DD date.
 */
export function getUkWeekday(dateStr: string): number {
  return new Date(parseIsoDateToUtcMs(dateStr)).getUTCDay();
}
