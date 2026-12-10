import { validateSchedule } from "./validateSchedule";

describe("validateSchedule", () => {
  it("accepts valid upcoming schedule matching expected weekday", () => {
    const res = validateSchedule({
      todayStr: "2026-12-10",
      expectedWeekday: 1, // Monday
      collections: [
        {
          collectionDate: "2026-12-14", // Monday
          binTypes: ["Blue Recycling Bin", "Food Caddy"],
          source: "recurrence",
        },
      ],
    });
    expect(res.status).toBe("ok");
    expect(res.nextWeekday).toBe(1);
    expect(res.validCollections).toHaveLength(1);
  });

  it("rejects empty, past, >35-day, and HTML-polluted schedules as invalid", () => {
    expect(
      validateSchedule({ todayStr: "2026-12-10", collections: [] }).status
    ).toBe("invalid");

    expect(
      validateSchedule({
        todayStr: "2026-12-10",
        collections: [
          {
            collectionDate: "2026-12-09",
            binTypes: ["Green Bin"],
            source: "ukbcd",
          },
        ],
      }).status
    ).toBe("invalid");

    expect(
      validateSchedule({
        todayStr: "2026-12-10",
        collections: [
          {
            collectionDate: "2027-02-01",
            binTypes: ["Green Bin"],
            source: "ukbcd",
          },
        ],
      }).status
    ).toBe("invalid");

    expect(
      validateSchedule({
        todayStr: "2026-12-10",
        collections: [
          {
            collectionDate: "2026-12-14",
            binTypes: ["<div>Raw HTML dump</div>"],
            source: "ukbcd",
          },
        ],
      }).status
    ).toBe("invalid");
  });

  it("flags weekday drift as anomaly outside bank holidays but allows during bank holiday week", () => {
    const drifted = validateSchedule({
      todayStr: "2026-12-10",
      expectedWeekday: 1, // Monday
      bankHolidays: [{ title: "Christmas Day", date: "2026-12-25" }],
      collections: [
        {
          collectionDate: "2026-12-16", // Wednesday, not near Christmas
          binTypes: ["Green Bin"],
          source: "ukbcd",
        },
      ],
    });
    expect(drifted.status).toBe("anomaly");

    const holidayShift = validateSchedule({
      todayStr: "2026-12-24",
      expectedWeekday: 5, // Friday
      bankHolidays: [{ title: "Christmas Day", date: "2026-12-25" }],
      collections: [
        {
          collectionDate: "2026-12-28", // Monday shift for Christmas
          binTypes: ["Green Bin"],
          source: "recurrence",
        },
      ],
    });
    expect(holidayShift.status).toBe("ok");
  });
});
