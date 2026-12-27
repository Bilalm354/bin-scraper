import { formatUkShortDate } from "../date/ukDate";

export const SAMPLE_BINS = ["Green Refuse Bin", "Food Waste Caddy"];
export const SAMPLE_COUNCIL = "boston";
export const SAMPLE_TOKEN = "your-link";
export const SAMPLE_LINK = `binday.org/r/${SAMPLE_TOKEN}`;

/**
 * Example reminder for the homepage, split so the link can be styled.
 * Kept separate from `formatReminderSms` because that pulls the SMS sender into
 * the browser bundle. A test keeps the wording identical to the real text.
 */
export function sampleReminderBody(dateStr: string): string {
  return `Bin Day: Tomorrow (${formatUkShortDate(dateStr)}) - ${SAMPLE_BINS.join(" & ")}\nCheck: binday.org/c/${SAMPLE_COUNCIL}\nStop or report: `;
}
