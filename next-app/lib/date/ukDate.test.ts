import {
  formatUkShortDate,
  getUkDateString,
  getUkTomorrowDateString,
  getUkWeekday,
} from "./ukDate";

describe("ukDate", () => {
  it("resolves Europe/London date across BST and GMT boundaries", () => {
    // 2026-03-29 00:30 UTC is 00:30 GMT (still March 29 before 01:00 clock change)
    expect(getUkDateString(new Date("2026-03-29T00:30:00Z"))).toBe("2026-03-29");

    // 2026-03-29 23:30 UTC is 2026-03-30 00:30 BST! Tomorrow must be 2026-03-31
    expect(getUkDateString(new Date("2026-03-29T23:30:00Z"))).toBe("2026-03-30");
    expect(getUkTomorrowDateString(new Date("2026-03-29T23:30:00Z"))).toBe(
      "2026-03-31"
    );

    // 2026-10-24 22:30 UTC is 23:30 BST (Oct 24) -> tomorrow Oct 25
    expect(getUkDateString(new Date("2026-10-24T22:30:00Z"))).toBe("2026-10-24");
    expect(getUkTomorrowDateString(new Date("2026-10-24T22:30:00Z"))).toBe(
      "2026-10-25"
    );

    // Year boundary
    expect(getUkTomorrowDateString(new Date("2026-12-31T19:00:00Z"))).toBe(
      "2027-01-01"
    );
  });

  it("formats short UK dates and weekdays cleanly", () => {
    expect(formatUkShortDate("2026-12-14")).toBe("Mon 14 Dec");
    expect(getUkWeekday("2026-12-14")).toBe(1);
    expect(formatUkShortDate("2027-01-02")).toBe("Sat 2 Jan");
    expect(getUkWeekday("2027-01-02")).toBe(6);
  });
});
