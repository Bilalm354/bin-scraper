import {
  clearBankHolidayCache,
  fetchUkBankHolidays,
  getUpcomingUnverifiedHolidays,
  isNearBankHoliday,
  type BankHolidayEvent,
} from "./bankHolidays";

const SAMPLE_HOLIDAYS: BankHolidayEvent[] = [
  { title: "Christmas Day", date: "2026-12-25" },
  { title: "Boxing Day", date: "2026-12-28" },
  { title: "New Year's Day", date: "2027-01-01" },
];

describe("bankHolidays", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    clearBankHolidayCache();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("detects dates within window of a UK bank holiday", () => {
    expect(isNearBankHoliday("2026-12-28", SAMPLE_HOLIDAYS, 7)).toBe(true);
    expect(isNearBankHoliday("2026-12-19", SAMPLE_HOLIDAYS, 7)).toBe(true);
    expect(isNearBankHoliday("2026-12-10", SAMPLE_HOLIDAYS, 7)).toBe(false);
  });

  it("flags recurrence councils missing overrides within 14 days of a bank holiday", () => {
    const alerts = getUpcomingUnverifiedHolidays({
      holidays: SAMPLE_HOLIDAYS,
      councilSlugs: ["boston", "other-council"],
      existingOverrides: [
        { councilSlug: "boston", originalDate: "2026-12-25" },
      ],
      todayStr: "2026-12-15",
      lookaheadDays: 14,
    });

    // 2026-12-28 is within 3 days of 2026-12-25 override so Boston covers that cluster,
    // while other-council has no overrides for 2026-12-25 and 2026-12-28.
    expect(alerts.map((a) => `${a.councilSlug}:${a.holiday.date}`)).toEqual([
      "other-council:2026-12-25",
      "other-council:2026-12-28",
    ]);
  });

  it("fetches GOV.UK bank holidays JSON", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        "england-and-wales": { events: SAMPLE_HOLIDAYS },
      }),
    }) as unknown as typeof fetch;

    const events = await fetchUkBankHolidays();
    expect(events).toEqual(SAMPLE_HOLIDAYS);
  });
});
