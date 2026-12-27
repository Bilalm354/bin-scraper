import { addDaysIso, diffDaysIso } from "./recurrenceEngine";

export interface BankHolidayEvent {
  title: string;
  date: string; // YYYY-MM-DD
  notes?: string;
  bunting?: boolean;
}

const GOV_UK_BANK_HOLIDAYS_URL = "https://www.gov.uk/bank-holidays.json";

let cachedHolidays: BankHolidayEvent[] | null = null;

export function clearBankHolidayCache() {
  cachedHolidays = null;
}

export async function fetchUkBankHolidays(
  region: "england-and-wales" | "scotland" | "northern-ireland" = "england-and-wales"
): Promise<BankHolidayEvent[]> {
  if (cachedHolidays && region === "england-and-wales") {
    return cachedHolidays;
  }

  const response = await fetch(GOV_UK_BANK_HOLIDAYS_URL, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(
      `GOV.UK bank holidays API responded with HTTP ${response.status}`
    );
  }

  const json = (await response.json()) as Record<
    string,
    { events?: BankHolidayEvent[] }
  >;
  const events = json[region]?.events ?? [];

  if (region === "england-and-wales") {
    cachedHolidays = events;
  }
  return events;
}

export function isNearBankHoliday(
  dateStr: string,
  holidays: BankHolidayEvent[],
  windowDays = 7
): boolean {
  return holidays.some((h) => {
    try {
      return Math.abs(diffDaysIso(dateStr, h.date)) <= windowDays;
    } catch {
      return false;
    }
  });
}

export interface UnverifiedHolidayAlert {
  councilSlug: string;
  holiday: BankHolidayEvent;
}

export function getUpcomingUnverifiedHolidays({
  holidays,
  existingOverrides,
  councilSlugs,
  todayStr,
  lookaheadDays = 14,
}: {
  holidays: BankHolidayEvent[];
  existingOverrides: Array<{ councilSlug: string; originalDate: string }>;
  councilSlugs: string[];
  todayStr: string;
  lookaheadDays?: number;
}): UnverifiedHolidayAlert[] {
  const windowEnd = addDaysIso(todayStr, lookaheadDays);
  const upcoming = holidays.filter(
    (h) => h.date >= todayStr && h.date <= windowEnd
  );

  const alerts: UnverifiedHolidayAlert[] = [];
  for (const councilSlug of councilSlugs) {
    for (const holiday of upcoming) {
      const hasOverride = existingOverrides.some((o) => {
        if (o.councilSlug !== councilSlug) return false;
        try {
          return Math.abs(diffDaysIso(o.originalDate, holiday.date)) <= 3;
        } catch {
          return false;
        }
      });
      if (!hasOverride) {
        alerts.push({ councilSlug, holiday });
      }
    }
  }

  return alerts;
}
