import type { NormalizedCollection } from "../providers/types";
import {
  applyHolidayOverrides,
  findUnconfirmedHolidayDates,
} from "./applyHolidayOverrides";

const col = (collectionDate: string, ...binTypes: string[]): NormalizedCollection => ({
  collectionDate,
  binTypes,
  source: "ukbcd",
});
const bankHolidays = [
  { title: "Christmas Day", date: "2026-12-25" },
  { title: "New Year's Day", date: "2027-01-01" },
];
const newYear = [{ originalDate: "2027-01-01", revisedDate: "2026-12-31" }];

describe("applyHolidayOverrides", () => {
  it("moves a scraped date that the council has not adjusted (Leicester)", () => {
    const res = applyHolidayOverrides({
      collections: [col("2027-01-01", "Refuse", "Recycling")],
      overrides: newYear,
      expectedWeekday: 5,
      todayStr: "2026-12-26",
    });
    expect(res.collections).toEqual([col("2026-12-31", "Recycling", "Refuse")]);
    expect(res.movedFrom).toEqual(["2027-01-01"]);
  });

  it("does not shift a date the council already revised (West Suffolk)", () => {
    const res = applyHolidayOverrides({
      collections: [col("2027-01-04", "Black Bins")],
      overrides: [{ originalDate: "2027-01-04", revisedDate: "2027-01-06" }],
      expectedWeekday: 4,
      todayStr: "2026-12-26",
    });
    expect(res.collections).toEqual([col("2027-01-04", "Black Bins")]);
    expect(res.movedFrom).toEqual([]);
  });

  it("drops a collection that moved to a day already gone", () => {
    const res = applyHolidayOverrides({
      collections: [col("2027-01-01", "Refuse")],
      overrides: newYear,
      expectedWeekday: 5,
      todayStr: "2027-01-01",
    });
    expect(res).toEqual({ collections: [], movedFrom: ["2027-01-01"] });
  });

  it("only moves bank holiday dates when the usual weekday is unknown", () => {
    const run = (date: string) =>
      applyHolidayOverrides({
        collections: [col(date, "Refuse")],
        overrides: [
          ...newYear,
          { originalDate: "2026-12-30", revisedDate: "2026-12-29" },
        ],
        expectedWeekday: null,
        bankHolidays,
        todayStr: "2026-12-26",
      }).collections[0].collectionDate;
    expect(run("2027-01-01")).toBe("2026-12-31");
    expect(run("2026-12-30")).toBe("2026-12-30");
  });

  it("applies a bin-specific change to that bin only", () => {
    const res = applyHolidayOverrides({
      collections: [col("2027-01-01", "Food", "Refuse")],
      overrides: [{ ...newYear[0], binType: "refuse" }],
      expectedWeekday: 5,
      todayStr: "2026-12-26",
    });
    expect(res.collections).toEqual([
      col("2026-12-31", "Refuse"),
      col("2027-01-01", "Food"),
    ]);
    expect(res.movedFrom).toEqual([]);
  });
});

describe("findUnconfirmedHolidayDates", () => {
  it("flags a collection on a bank holiday until someone confirms it", () => {
    const collections = [col("2026-12-25", "Refuse")];
    expect(
      findUnconfirmedHolidayDates({ collections, overrides: [], bankHolidays })
    ).toEqual([bankHolidays[0]]);
    expect(
      findUnconfirmedHolidayDates({
        collections,
        overrides: [{ originalDate: "2026-12-25", revisedDate: "2026-12-25" }],
        bankHolidays,
      })
    ).toEqual([]);
  });
});
