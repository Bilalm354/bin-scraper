import { isDateUnsure, type CouncilOverride } from "./unsureDates";

const bankHolidays = [
  { title: "Christmas Day", date: "2026-12-25" },
  { title: "Boxing Day (substitute day)", date: "2026-12-28" },
];
const override = (o: Partial<CouncilOverride>): CouncilOverride => ({
  councilSlug: "boston",
  originalDate: "2026-12-28",
  revisedDate: "2027-01-02",
  binType: null,
  verifiedAt: new Date(),
  ...o,
});
const check = (
  date: string,
  readFromCouncil: boolean,
  overrides: CouncilOverride[] = []
) =>
  isDateUnsure({ date, binTypes: ["Food"], readFromCouncil, overrides, bankHolidays });

describe("isDateUnsure", () => {
  it("doubts dates we worked out ourselves in the days after a holiday", () => {
    expect(check("2026-12-28", false)).toBe(true);
    expect(check("2027-01-02", false)).toBe(true);
    expect(check("2027-01-04", false)).toBe(false);
    expect(check("2026-12-24", false)).toBe(false);
  });

  it("trusts them once someone has confirmed the holiday", () => {
    expect(check("2026-12-29", false, [override({})])).toBe(false);
  });

  it("doubts a council's own date only on the holiday itself", () => {
    expect(check("2026-12-28", true)).toBe(true);
    expect(check("2026-12-29", true)).toBe(false);
    expect(check("2026-12-28", true, [override({ revisedDate: "2026-12-28" })])).toBe(false);
  });

  it("doubts a date with an unconfirmed override, only for its bins", () => {
    const range = (binType: string | null) => [
      override({}),
      override({ originalDate: "2026-12-30", verifiedAt: null, binType }),
    ];
    expect(check("2026-12-30", true, range(null))).toBe(true);
    expect(check("2026-12-30", false, range("Food"))).toBe(true);
    expect(check("2026-12-30", false, range("Paper"))).toBe(false);
  });
});
