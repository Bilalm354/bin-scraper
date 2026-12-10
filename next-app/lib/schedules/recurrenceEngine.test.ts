import {
  addDaysIso,
  generateRecurrenceCollections,
} from "./recurrenceEngine";

describe("recurrenceEngine", () => {
  it("merges weekly and fortnightly collections onto shared calendar dates", () => {
    const collections = generateRecurrenceCollections({
      fromDate: "2026-12-07",
      daysAhead: 21,
      rules: [
        {
          binType: "Food Waste Caddy",
          anchorDate: "2026-11-30",
          intervalDays: 7,
        },
        {
          binType: "Blue Recycling Bin",
          anchorDate: "2026-12-07",
          intervalDays: 14,
        },
        {
          binType: "Green Refuse Bin",
          anchorDate: "2026-12-14",
          intervalDays: 14,
        },
      ],
    });

    expect(collections).toEqual([
      {
        collectionDate: "2026-12-07",
        binTypes: ["Blue Recycling Bin", "Food Waste Caddy"],
        source: "recurrence",
      },
      {
        collectionDate: "2026-12-14",
        binTypes: ["Food Waste Caddy", "Green Refuse Bin"],
        source: "recurrence",
      },
      {
        collectionDate: "2026-12-21",
        binTypes: ["Blue Recycling Bin", "Food Waste Caddy"],
        source: "recurrence",
      },
      {
        collectionDate: "2026-12-28",
        binTypes: ["Food Waste Caddy", "Green Refuse Bin"],
        source: "recurrence",
      },
    ]);
  });

  it("applies council-wide and bin-specific bank holiday overrides across year boundary", () => {
    const collections = generateRecurrenceCollections({
      fromDate: "2026-12-24",
      daysAhead: 14,
      rules: [
        {
          binType: "Green Refuse Bin",
          anchorDate: "2026-12-11",
          intervalDays: 14, // hits 2026-12-25
        },
        {
          binType: "Purple Paper/Card Bin",
          anchorDate: "2026-12-28",
          intervalDays: 28, // hits 2026-12-28
        },
      ],
      overrides: [
        {
          originalDate: "2026-12-25",
          revisedDate: "2026-12-28", // Friday moves to Monday
          binType: null,
        },
        {
          originalDate: "2026-12-28",
          revisedDate: "2027-01-02", // Purple moves to Saturday Jan 2 (year boundary)
          binType: "Purple Paper/Card Bin",
        },
      ],
    });

    expect(collections).toEqual([
      {
        collectionDate: "2026-12-28",
        binTypes: ["Green Refuse Bin"],
        source: "recurrence",
      },
      {
        collectionDate: "2027-01-02",
        binTypes: ["Purple Paper/Card Bin"],
        source: "recurrence",
      },
    ]);
  });

  it("captures an earlier collection shifted forward into the target window", () => {
    const collections = generateRecurrenceCollections({
      fromDate: "2026-12-29",
      daysAhead: 7,
      rules: [
        {
          binType: "Blue Recycling Bin",
          anchorDate: "2026-12-28",
          intervalDays: 14,
        },
      ],
      overrides: [
        {
          originalDate: "2026-12-28",
          revisedDate: "2026-12-30",
        },
      ],
    });

    expect(collections).toEqual([
      {
        collectionDate: "2026-12-30",
        binTypes: ["Blue Recycling Bin"],
        source: "recurrence",
      },
    ]);
  });

  it("handles leap year arithmetic cleanly", () => {
    expect(addDaysIso("2028-02-28", 2)).toBe("2028-03-01");
  });
});
