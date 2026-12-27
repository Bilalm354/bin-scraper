import { getManualCheckReason } from "./manualCheck";

const holidays = [{ title: "Good Friday", date: "2027-03-26" }];

describe("getManualCheckReason", () => {
  it("is due three days before a bank holiday and on the 1st", () => {
    expect(getManualCheckReason("2027-03-23", holidays)).toContain("Good Friday");
    expect(getManualCheckReason("2027-03-01", holidays)).toBe("Monthly check");
    expect(getManualCheckReason("2027-03-24", holidays)).toBeNull();
  });
});
