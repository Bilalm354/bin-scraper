import { planForTomorrow } from "./movedCollections";

const days = (rows: Record<string, string[]>) =>
  Object.entries(rows).map(([collectionDate, binTypes]) => ({
    collectionDate,
    binTypes,
  }));

describe("planForTomorrow", () => {
  const wed = days({
    "2026-12-16": ["Food"],
    "2026-12-23": ["Black", "Food"],
    "2027-01-02": ["Blue", "Food"],
  });

  it("gives a plain reminder on the usual day", () => {
    expect(
      planForTomorrow({ collections: wed, tomorrow: "2026-12-23", expectedWeekday: 3 })
    ).toEqual({ binTypes: ["Black", "Food"] });
  });

  it("says when a whole collection moved later", () => {
    expect(
      planForTomorrow({ collections: wed, tomorrow: "2026-12-30", expectedWeekday: 3 })
    ).toEqual({ binTypes: [], moved: wed[2] });
  });

  it("flags the real day as unusual", () => {
    expect(
      planForTomorrow({ collections: wed, tomorrow: "2027-01-02", expectedWeekday: 3 })
    ).toEqual({ binTypes: ["Blue", "Food"], usualWeekday: 3 });
  });

  it("stays quiet on other days and in a normal week off", () => {
    expect(
      planForTomorrow({ collections: wed, tomorrow: "2026-12-29", expectedWeekday: 3 })
    ).toBeNull();
    expect(
      planForTomorrow({
        collections: days({ "2026-12-02": ["Refuse"], "2026-12-16": ["Refuse"] }),
        tomorrow: "2026-12-09",
        expectedWeekday: 3,
      })
    ).toBeNull();
  });

  it("sends nothing on the usual day after an early collection", () => {
    // Leicester: Friday collections moved to Thursday two weeks running.
    const collections = days({
      "2026-12-18": ["Refuse"],
      "2026-12-24": ["Refuse"],
      "2026-12-31": ["Refuse"],
      "2027-01-08": ["Refuse"],
    });
    const plan = (tomorrow: string) =>
      planForTomorrow({ collections, tomorrow, expectedWeekday: 5 });
    expect(plan("2026-12-24")).toEqual({ binTypes: ["Refuse"], usualWeekday: 5 });
    expect(plan("2026-12-25")).toBeNull();
    expect(plan("2027-01-01")).toBeNull();
  });

  it("names only the bins that moved", () => {
    const collections = days({
      "2026-12-21": ["Food", "Green"],
      "2026-12-28": ["Food"],
      "2026-12-29": ["Purple"],
    });
    expect(
      planForTomorrow({ collections, tomorrow: "2026-12-28", expectedWeekday: 1 })
    ).toEqual({ binTypes: ["Food"], moved: collections[2] });
  });

  it("does not mistake the next round, moved early, for this one", () => {
    const collections = days({
      "2026-12-11": ["Food", "Grey"],
      "2026-12-18": ["Food", "Green"],
      "2026-12-21": ["Food", "Green"],
    });
    expect(
      planForTomorrow({ collections, tomorrow: "2026-12-18", expectedWeekday: 5 })
    ).toEqual({ binTypes: ["Food", "Green"] });
  });

  it("falls back to a plain reminder when the usual day is unknown or not backed by the dates", () => {
    const collections = days({ "2026-12-31": ["Refuse"], "2027-01-07": ["Refuse"] });
    for (const expectedWeekday of [null, 5]) {
      expect(
        planForTomorrow({ collections, tomorrow: "2026-12-31", expectedWeekday })
      ).toEqual({ binTypes: ["Refuse"] });
    }
    expect(
      planForTomorrow({ collections, tomorrow: "2027-01-06", expectedWeekday: 3 })
    ).toBeNull();
  });
});
