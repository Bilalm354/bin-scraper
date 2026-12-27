import {
  calculateSmsSegments,
  type SmsSegmentInfo,
} from "../../functions/sendSms";
import { getCouncilCheckPath } from "../councils/councilCheckLink";
import { formatUkShortDate, SHORT_WEEKDAYS } from "../date/ukDate";
import type { TomorrowPlan } from "./movedCollections";

const GSM7_ALLOWED_CHARS = new Set(
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"
);

export function toGsm7SafeText(raw: string): string {
  const asciiReplaced = raw
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\s+/g, " ")
    .trim();

  let clean = "";
  for (const ch of asciiReplaced) {
    if (GSM7_ALLOWED_CHARS.has(ch)) {
      clean += ch;
    }
  }
  return clean.replace(/\s+/g, " ").trim();
}

function formatBinList(bins: string[]): string {
  if (bins.length === 0) return "Bin";
  if (bins.length === 1) return bins[0];
  if (bins.length === 2) return `${bins[0]} & ${bins[1]}`;
  return `${bins.slice(0, -1).join(", ")} & ${bins[bins.length - 1]}`;
}

/** Bin lists from full to shortest, for when the text would be too long. */
function binListOptions(bins: string[]): string[] {
  const options = [formatBinList(bins)];
  if (bins.length > 2) {
    options.push(`${bins[0]}, ${bins[1]} +${bins.length - 2} more`);
  }
  if (bins.length > 1) options.push(`${bins[0]} +${bins.length - 1} more`);
  return options;
}

function cleanBinNames(binTypes: string[]): string[] {
  const clean = binTypes.map(toGsm7SafeText).filter(Boolean);
  return clean.length > 0 ? clean : ["Bin collection"];
}

/**
 * Writes the evening text about tomorrow.
 *
 * - Normal day: tomorrow's bins.
 * - `usualWeekday`: tomorrow's bins, flagged as not the usual day.
 * - `moved` with bins tomorrow: tomorrow's bins, then the ones that moved.
 * - `isUnsure`: tomorrow's bins, saying a bank holiday may change the date.
 * - `moved` with none tomorrow: says so and gives the real date.
 */
export function formatReminderSms({
  dateStr,
  binTypes,
  usualWeekday,
  moved,
  isUnsure = false,
  councilSlug,
  reportToken,
  appBaseUrl = "https://binday.org",
}: TomorrowPlan & {
  dateStr: string;
  /** Nobody has confirmed this date, so do not state it as fact. */
  isUnsure?: boolean;
  /** Adds the link to the council's own checker, when we have one. */
  councilSlug?: string | null;
  reportToken: string;
  appBaseUrl?: string;
}): { message: string } & SmsSegmentInfo {
  const shortDate = formatUkShortDate(dateStr);
  const compactHost = appBaseUrl
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");
  const checkPath = councilSlug ? getCouncilCheckPath(councilSlug) : null;
  const links =
    (checkPath ? `\nCheck: ${compactHost}${checkPath}` : "") +
    `\nStop or report: ${compactHost}/r/${reportToken}`;

  const movedDate = moved ? formatUkShortDate(moved.collectionDate) : "";
  const isMovedOnly = moved !== undefined && binTypes.length === 0;

  let prefix = `Bin Day: Tomorrow (${shortDate}) - `;
  let suffix = links;
  if (isUnsure) {
    prefix = `Bin Day: Your collection tomorrow (${shortDate}) may change for the bank holiday. Please check - `;
  } else if (isMovedOnly) {
    prefix = `Bin Day: No collection tomorrow (${shortDate}). Next is ${movedDate} - `;
    suffix = `. We'll text you the night before.${links}`;
  } else if (usualWeekday !== undefined) {
    prefix = `Bin Day: Tomorrow (${shortDate}, not the usual ${SHORT_WEEKDAYS[usualWeekday]}) - `;
  }

  const mainBins = cleanBinNames(isMovedOnly ? moved.binTypes : binTypes);
  const notes =
    moved && !isMovedOnly
      ? binListOptions(cleanBinNames(moved.binTypes)).map(
          (bins) => `. Not ${bins}: next on ${movedDate}`
        )
      : [""];

  // Shorten the lists step by step to stay within 2 segments.
  for (const bins of binListOptions(mainBins)) {
    for (const note of notes) {
      const message = `${prefix}${bins}${note}${suffix}`;
      const info = calculateSmsSegments(message);
      if (info.encoding === "GSM-7" && info.segments <= 2) {
        return { message, ...info };
      }
    }
  }

  const note = moved && !isMovedOnly ? `. Other bins: ${movedDate}` : "";
  const maxBinChars = Math.max(
    8,
    306 - prefix.length - note.length - suffix.length
  );
  const joined = formatBinList(mainBins);
  const truncatedBins =
    joined.length > maxBinChars
      ? `${joined.slice(0, maxBinChars - 3).trimEnd()}...`
      : joined;
  const message = `${prefix}${truncatedBins}${note}${suffix}`;
  return { message, ...calculateSmsSegments(message) };
}
