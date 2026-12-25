import {
  mergeSameDayCollections,
  type NormalizedCollection,
} from "../providers/types";

export interface RecurrenceRuleInput {
  binType: string;
  anchorDate: string;
  intervalDays: number;
  isActive?: boolean;
}

export interface HolidayOverrideInput {
  originalDate: string;
  revisedDate: string;
  binType?: string | null;
}

const MS_PER_DAY = 86_400_000;

export function parseIsoDateToUtcMs(dateStr: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) {
    throw new Error(`Invalid ISO date string: "${dateStr}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Out-of-range ISO date string: "${dateStr}"`);
  }
  return ms;
}

export function formatUtcMsToIsoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDaysIso(dateStr: string, days: number): string {
  return formatUtcMsToIsoDate(parseIsoDateToUtcMs(dateStr) + days * MS_PER_DAY);
}

export function diffDaysIso(laterDate: string, earlierDate: string): number {
  return Math.round(
    (parseIsoDateToUtcMs(laterDate) - parseIsoDateToUtcMs(earlierDate)) /
      MS_PER_DAY
  );
}

export function findMatchingOverride(
  occurrenceDate: string,
  binType: string,
  overrides: HolidayOverrideInput[]
): HolidayOverrideInput | undefined {
  const normalizedBin = binType.trim().toLowerCase();
  const specific = overrides.find(
    (o) =>
      o.originalDate === occurrenceDate &&
      o.binType &&
      o.binType.trim().toLowerCase() === normalizedBin
  );
  if (specific) {
    return specific;
  }
  return overrides.find(
    (o) =>
      o.originalDate === occurrenceDate &&
      (!o.binType || o.binType.trim() === "")
  );
}

export function generateRecurrenceCollections({
  rules,
  overrides = [],
  fromDate,
  daysAhead = 35,
}: {
  rules: RecurrenceRuleInput[];
  overrides?: HolidayOverrideInput[];
  fromDate: string;
  daysAhead?: number;
}): NormalizedCollection[] {
  const endDate = addDaysIso(fromDate, daysAhead);
  // Look slightly outside the window in case a holiday shift pulls an edge date in or out
  const searchStart = addDaysIso(fromDate, -14);
  const searchEnd = addDaysIso(endDate, 14);

  const items: Array<{ collectionDate: string; binType: string }> = [];

  for (const rule of rules) {
    if (rule.isActive === false) {
      continue;
    }
    if (!Number.isInteger(rule.intervalDays) || rule.intervalDays <= 0) {
      throw new Error(
        `Invalid recurrence intervalDays (${rule.intervalDays}) for bin "${rule.binType}"`
      );
    }

    const offsetDays = diffDaysIso(searchStart, rule.anchorDate);
    const stepsFromAnchor = Math.ceil(offsetDays / rule.intervalDays);
    let current = addDaysIso(
      rule.anchorDate,
      stepsFromAnchor * rule.intervalDays
    );

    while (current <= searchEnd) {
      const override = findMatchingOverride(current, rule.binType, overrides);
      const effectiveDate = override ? override.revisedDate : current;

      if (effectiveDate >= fromDate && effectiveDate <= endDate) {
        items.push({
          collectionDate: effectiveDate,
          binType: rule.binType,
        });
      }

      current = addDaysIso(current, rule.intervalDays);
    }
  }

  return mergeSameDayCollections(items, "recurrence");
}
