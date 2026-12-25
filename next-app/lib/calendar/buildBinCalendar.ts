import crypto from "node:crypto";
import { addDaysIso } from "../schedules/recurrenceEngine";

export interface CalendarCollection {
  collectionDate: string;
  binTypes: string[];
}

function escapeIcsText(value: string): string {
  return value
    .replace(/[\p{Cc}\p{Cf}]+/gu, " ")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/ {2,}/g, " ")
    .trim();
}

/** RFC 5545: lines are at most 75 octets, continued with a leading space. */
function foldLine(line: string): string {
  const parts: string[] = [];
  let current = "";
  let bytes = 0;
  for (const ch of line) {
    const size = Buffer.byteLength(ch);
    if (bytes + size > 75) {
      parts.push(current);
      current = " ";
      bytes = 1;
    }
    current += ch;
    bytes += size;
  }
  parts.push(current);
  return parts.join("\r\n");
}

const toIcsDate = (iso: string) => iso.replace(/-/g, "");

const toIcsTimestamp = (date: Date) =>
  `${date.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;

/**
 * Builds an iCalendar feed with one all-day event per collection date.
 * It takes only dates and bin types, so an address or council cannot leak in.
 */
export function buildBinCalendar({
  collections,
  uidSeed,
  now = new Date(),
}: {
  collections: CalendarCollection[];
  /** Keeps event IDs stable between fetches. Only ever used hashed. */
  uidSeed: string;
  now?: Date;
}): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Bin Day//binday.org//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Bin Day",
    "REFRESH-INTERVAL;VALUE=DURATION:PT12H",
    "X-PUBLISHED-TTL:PT12H",
  ];

  for (const { collectionDate, binTypes } of collections) {
    const uid = crypto
      .createHash("sha256")
      .update(`${uidSeed}:${collectionDate}`)
      .digest("hex")
      .slice(0, 32);
    const summary =
      binTypes.map((bin) => bin.trim()).filter(Boolean).join(", ") ||
      "Bin collection";
    lines.push(
      "BEGIN:VEVENT",
      `UID:${uid}@binday.org`,
      `DTSTAMP:${toIcsTimestamp(now)}`,
      `DTSTART;VALUE=DATE:${toIcsDate(collectionDate)}`,
      `DTEND;VALUE=DATE:${toIcsDate(addDaysIso(collectionDate, 1))}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT"
    );
  }

  lines.push("END:VCALENDAR");
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}
