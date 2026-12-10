import {
  mergeSameDayCollections,
  type NormalizedCollection,
} from "./types";

function unescapeIcsText(value: string): string {
  return value
    .replace(/\\n/gi, " ")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

function parseIcsDate(rawValue: string): string | null {
  const clean = rawValue.trim();
  const match = /^(\d{4})(\d{2})(\d{2})/.exec(clean);
  if (!match) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

export function parseIcsCollections(
  icsContent: string,
  fromDate = new Date().toISOString().slice(0, 10)
): NormalizedCollection[] {
  // Unfold RFC 5545 folded lines
  const unfolded = icsContent.replace(/\r?\n[ \t]/g, "");
  const lines = unfolded.split(/\r?\n/);

  const rawItems: Array<{ collectionDate: string; binType: string }> = [];
  let inEvent = false;
  let currentDate: string | null = null;
  let currentSummary: string | null = null;

  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      inEvent = true;
      currentDate = null;
      currentSummary = null;
      continue;
    }

    if (line === "END:VEVENT") {
      if (inEvent && currentDate && currentSummary && currentDate >= fromDate) {
        rawItems.push({
          collectionDate: currentDate,
          binType: currentSummary,
        });
      }
      inEvent = false;
      continue;
    }

    if (!inEvent) continue;

    const colonIndex = line.indexOf(":");
    if (colonIndex === -1) continue;

    const keyPart = line.slice(0, colonIndex).toUpperCase();
    const valuePart = line.slice(colonIndex + 1);
    const propName = keyPart.split(";")[0];

    if (propName === "DTSTART") {
      currentDate = parseIcsDate(valuePart);
    } else if (propName === "SUMMARY") {
      currentSummary = unescapeIcsText(valuePart);
    }
  }

  return mergeSameDayCollections(rawItems, "ics");
}

export async function fetchIcsCollections({
  icsUrl,
  fromDate,
}: {
  icsUrl: string;
  fromDate?: string;
}): Promise<NormalizedCollection[]> {
  const response = await fetch(icsUrl, {
    headers: { Accept: "text/calendar, text/plain" },
  });

  if (!response.ok) {
    throw new Error(
      `ICS feed responded with HTTP ${response.status} ${response.statusText}`
    );
  }

  const content = await response.text();
  const collections = parseIcsCollections(content, fromDate);
  if (collections.length === 0) {
    throw new Error("ICS feed contained no upcoming collection events");
  }
  return collections;
}
