import {
  buildPublicStats,
  councilCountLine,
  startOfIsoWeekUtc,
  trimLeadingZeroMessages,
} from "./publicStats";

describe("startOfIsoWeekUtc", () => {
  it("returns the Monday for any day of the week", () => {
    expect(startOfIsoWeekUtc(new Date("2026-12-13T23:00:00Z"))).toBe(
      "2026-12-07",
    ); // Sunday
    expect(startOfIsoWeekUtc(new Date("2026-12-07T00:00:00Z"))).toBe(
      "2026-12-07",
    ); // Monday
    expect(startOfIsoWeekUtc(new Date("2026-12-10T12:00:00Z"))).toBe(
      "2026-12-07",
    );
  });
});

describe("councilCountLine", () => {
  it("shows the live count", () => {
    expect(councilCountLine(13)).toBe("Live across 13 councils so far.");
    expect(councilCountLine(1)).toBe("Live across 1 council so far.");
  });

  it("shows nothing when stats are missing or empty", () => {
    expect(councilCountLine(0)).toBeNull();
    expect(councilCountLine(NaN)).toBeNull();
  });
});

describe("buildPublicStats", () => {
  const now = new Date("2026-12-13T12:00:00Z");

  it("returns zero totals and an empty series with no data", () => {
    expect(buildPublicStats([], [], now)).toEqual({
      totals: { users: 0, messages: 0, bins: 0, councils: 0 },
      series: [],
    });
  });

  it("builds a gap-free cumulative series up to the current week", () => {
    const stats = buildPublicStats(
      [
        { week: "2026-11-16", count: 3 },
        { week: "2026-11-30", count: 2 },
      ],
      [{ week: "2026-11-23", count: 4, bins: 7 }],
      now,
      13,
    );
    expect(stats.totals).toEqual({
      users: 5,
      messages: 4,
      bins: 7,
      councils: 13,
    });
    expect(stats.series).toEqual([
      { week: "2026-11-16", users: 3, messages: 0 },
      { week: "2026-11-23", users: 3, messages: 4 },
      { week: "2026-11-30", users: 5, messages: 4 },
      { week: "2026-12-07", users: 5, messages: 4 },
    ]);
  });

  it("merges duplicate week rows", () => {
    const stats = buildPublicStats(
      [
        { week: "2026-12-07", count: 1 },
        { week: "2026-12-07", count: 2 },
      ],
      [],
      now,
    );
    expect(stats.series).toEqual([
      { week: "2026-12-07", users: 3, messages: 0 },
    ]);
  });
});

describe("trimLeadingZeroMessages", () => {
  it("keeps one baseline zero point before the first active message week", () => {
    const input = [
      { week: "2026-10-05", users: 2, messages: 0 },
      { week: "2026-10-12", users: 5, messages: 0 },
      { week: "2026-10-19", users: 8, messages: 0 },
      { week: "2026-10-26", users: 10, messages: 6 },
      { week: "2026-11-02", users: 12, messages: 14 },
    ];
    expect(trimLeadingZeroMessages(input)).toEqual([
      { week: "2026-10-19", users: 8, messages: 0 },
      { week: "2026-10-26", users: 10, messages: 6 },
      { week: "2026-11-02", users: 12, messages: 14 },
    ]);
  });

  it("returns the full series when messages start early or never become positive", () => {
    const early = [
      { week: "2026-12-07", users: 5, messages: 0 },
      { week: "2026-12-14", users: 6, messages: 4 },
    ];
    const none = [
      { week: "2026-12-07", users: 5, messages: 0 },
      { week: "2026-12-14", users: 6, messages: 0 },
    ];
    expect(trimLeadingZeroMessages(early)).toEqual(early);
    expect(trimLeadingZeroMessages(none)).toEqual(none);
  });
});
