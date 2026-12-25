import {
  calculateSmsSegments,
  type SmsSegmentInfo,
} from "../../functions/sendSms";
import { formatUkShortDate } from "../date/ukDate";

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

export function formatReminderSms({
  dateStr,
  binTypes,
  reportToken,
  appBaseUrl = "https://binday.org",
}: {
  dateStr: string;
  binTypes: string[];
  reportToken: string;
  appBaseUrl?: string;
}): { message: string } & SmsSegmentInfo {
  const shortDate = formatUkShortDate(dateStr);
  const compactHost = appBaseUrl
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");
  const link = `${compactHost}/r/${reportToken}`;

  const cleanBins = binTypes.map(toGsm7SafeText).filter(Boolean);
  const effectiveBins = cleanBins.length > 0 ? cleanBins : ["Bin collection"];

  const prefix = `Bin Day: Tomorrow (${shortDate}) - `;
  const suffix = `. Wrong day or want to stop? ${link}`;

  const candidateFull = `${prefix}${formatBinList(effectiveBins)}${suffix}`;
  const fullInfo = calculateSmsSegments(candidateFull);
  if (fullInfo.encoding === "GSM-7" && fullInfo.segments <= 2) {
    return { message: candidateFull, ...fullInfo };
  }

  // Try progressively shorter bin summaries before truncating beyond 2 segments
  if (effectiveBins.length > 2) {
    const firstTwo = `${effectiveBins[0]}, ${effectiveBins[1]} +${effectiveBins.length - 2} more`;
    const compact = `${prefix}${firstTwo}${suffix}`;
    const compactInfo = calculateSmsSegments(compact);
    if (compactInfo.encoding === "GSM-7" && compactInfo.segments <= 2) {
      return { message: compact, ...compactInfo };
    }
  }

  if (effectiveBins.length > 1) {
    const firstOne = `${effectiveBins[0]} +${effectiveBins.length - 1} more`;
    const compactOne = `${prefix}${firstOne}${suffix}`;
    const compactOneInfo = calculateSmsSegments(compactOne);
    if (compactOneInfo.encoding === "GSM-7" && compactOneInfo.segments <= 2) {
      return { message: compactOne, ...compactOneInfo };
    }
  }

  const maxBinChars = Math.max(8, 306 - prefix.length - suffix.length);
  const rawJoined = formatBinList(effectiveBins);
  const truncatedBins =
    rawJoined.length > maxBinChars
      ? `${rawJoined.slice(0, maxBinChars - 3).trimEnd()}...`
      : rawJoined;
  const finalMsg = `${prefix}${truncatedBins}${suffix}`;
  const finalInfo = calculateSmsSegments(finalMsg);

  return { message: finalMsg, ...finalInfo };
}
