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
  describe("weekday drift patterns", () => {
    const col = (collectionDate: string) => ({
      collectionDate,
      binTypes: ["Green Bin"],
      source: "ukbcd" as const,
    });

    it("accepts a one-off off-weekday date when later dates return to the usual day (Croydon, 12 Dec 2026)", () => {
      const res = validateSchedule({
        todayStr: "2026-12-12",
        expectedWeekday: 5, // Friday
        bankHolidays: [{ title: "Christmas Day", date: "2026-12-25" }],
        collections: [col("2026-12-12"), col("2026-12-18")], // Sat, then Fri
      });
      expect(res.status).toBe("ok");
      expect(res.nextWeekday).toBe(6);
      expect(res.offPatternDates).toEqual(["2026-12-12"]);
      expect(res.notice).toContain("One-off Saturday collection on 2026-12-12");
      expect(res.validCollections).toHaveLength(2);
    });

    it("flags a sustained drift where every date moved, and lists the dates", () => {
      const res = validateSchedule({
        todayStr: "2026-11-01",
        expectedWeekday: 5, // Friday
        collections: [col("2026-11-07"), col("2026-11-14"), col("2026-11-21")], // Saturdays
      });
      expect(res.status).toBe("anomaly");
      expect(res.reason).toContain("Dates returned: 2026-11-07, 2026-11-14, 2026-11-21");
      expect(res.offPatternDates).toHaveLength(3);
    });

    it("tolerates shifted rounds throughout the Christmas and New Year period", () => {
      const res = validateSchedule({
        todayStr: "2026-12-18",
        expectedWeekday: 5, // Friday
        bankHolidays: [],
        collections: [col("2026-12-19"), col("2027-01-02"), col("2027-01-16")], // Saturdays
      });
      expect(res.status).toBe("ok");
      expect(res.offPatternDates).toBeUndefined();
    });

    it("still accepts when the first date is on the usual day but a later one is not", () => {
      const res = validateSchedule({
        todayStr: "2026-11-01",
        expectedWeekday: 5,
        collections: [col("2026-11-06"), col("2026-11-14")], // Fri, Sat
      });
      expect(res.status).toBe("ok");
      expect(res.offPatternDates).toEqual(["2026-11-14"]);
      expect(res.notice).toBeUndefined();
    });
  });
});
