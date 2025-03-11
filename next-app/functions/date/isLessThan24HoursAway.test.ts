import { isLessThan24HoursAway } from "./isLessThan24HoursAway";

describe("isLessThan24HoursAway", () => {
  test("returns true for a timestamp within the next 24 hours", () => {
    const futureTimestamp = new Date();
    futureTimestamp.setHours(futureTimestamp.getHours() + 12); // 12 hours in the future
    expect(isLessThan24HoursAway(futureTimestamp)).toBe(true);
  });

  test("returns false for a timestamp more than 24 hours away", () => {
    const farFutureTimestamp = new Date();
    farFutureTimestamp.setHours(farFutureTimestamp.getHours() + 25); // 25 hours in the future
    expect(isLessThan24HoursAway(farFutureTimestamp)).toBe(false);
  });

  test("returns false for a timestamp in the past", () => {
    const pastTimestamp = new Date();
    pastTimestamp.setHours(pastTimestamp.getHours() - 5); // 5 hours in the past
    expect(isLessThan24HoursAway(pastTimestamp)).toBe(false);
  });

  test("returns true for a timestamp exactly 23 hours, 59 minutes from now", () => {
    const edgeTimestamp = new Date();
    edgeTimestamp.setHours(edgeTimestamp.getHours() + 23);
    edgeTimestamp.setMinutes(edgeTimestamp.getMinutes() + 59);
    expect(isLessThan24HoursAway(edgeTimestamp)).toBe(true);
  });

  test("returns false for a timestamp exactly 24 hours from now", () => {
    const exact24HoursAhead = new Date();
    exact24HoursAhead.setHours(exact24HoursAhead.getHours() + 24);
    expect(isLessThan24HoursAway(exact24HoursAhead)).toBe(false);
  });
});
