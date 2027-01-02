import { estimateDaysLeft } from "./daysLeft";

describe("estimateDaysLeft", () => {
  it("uses upcoming collections when they are busier", () => {
    // 28 texts of 1.5 parts in 14 days is 3 credits a day.
    expect(
      estimateDaysLeft(100, { upcomingTexts: 28, sentTexts: 10, sentSegments: 15 })
    ).toBe(33);
  });

  it("uses recent texts when councils list few dates", () => {
    // 56 parts in 28 days is 2 credits a day.
    expect(
      estimateDaysLeft(100, { upcomingTexts: 1, sentTexts: 56, sentSegments: 56 })
    ).toBe(50);
  });

  it("works before any text was sent, and says nothing without data", () => {
    expect(
      estimateDaysLeft(30, { upcomingTexts: 14, sentTexts: 0, sentSegments: 0 })
    ).toBe(20);
    expect(
      estimateDaysLeft(30, { upcomingTexts: 0, sentTexts: 0, sentSegments: 0 })
    ).toBeNull();
  });
});
