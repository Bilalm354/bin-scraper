import {
  alertFailingNumbers,
  findFailingNumbers,
  type FailingNumber,
  type SettledText,
} from "./failingNumbers";

const text = (
  day: number,
  deliveryStatus: string | null,
  userId = 1
): SettledText => ({
  userId,
  councilSlug: "camden",
  collectionDate: `2027-02-${String(day).padStart(2, "0")}`,
  deliveryStatus,
  checkedAt: new Date(Date.UTC(2027, 1, day, 7)),
});

const streaks = (texts: SettledText[]) =>
  findFailingNumbers(texts).map((f) => [f.userId, f.missedInARow]);

describe("findFailingNumbers", () => {
  it("flags three missed reminders in a row, in any row order", () => {
    expect(
      streaks([
        text(15, "not_delivered"),
        text(1, "delivered"),
        text(22, "not_delivered"),
        text(8, "not_delivered"),
      ])
    ).toEqual([[1, 3]]);
  });

  it("counts two tries for one collection once", () => {
    expect(
      streaks([
        text(1, "not_delivered"),
        text(1, "not_delivered"),
        text(8, "not_delivered"),
      ])
    ).toEqual([]);
  });

  it("starts again after a text arrives, even on the second try", () => {
    expect(
      streaks([
        text(1, "not_delivered"),
        text(8, "not_delivered"),
        text(15, "not_delivered"),
        text(22, "not_delivered"),
        text(22, "delivered"),
      ])
    ).toEqual([]);
  });

  it("ignores texts with no report and keeps people apart", () => {
    expect(
      streaks([
        text(1, "not_delivered"),
        text(8, "not_delivered"),
        text(15, null),
        text(22, "pending"),
        text(15, "not_delivered", 2),
      ])
    ).toEqual([]);
  });
});

describe("alertFailingNumbers", () => {
  const originalEnv = process.env;
  beforeEach(() => {
    process.env = { ...originalEnv, SMS_MODE: "live", VOODOO_SMS_API_KEY: "k" };
  });
  afterEach(() => {
    process.env = originalEnv;
  });

  const failing: FailingNumber = {
    userId: 7,
    councilSlug: "camden",
    missedInARow: 3,
    lastCheckedAt: new Date("2027-02-22T07:10:00Z"),
  };
  const run = async (now: string) => {
    const alertFn = jest.fn(async (input: { title: string; summary: string }) => {
      void input;
      return { sent: true };
    });
    await alertFailingNumbers({
      now: new Date(now),
      loadFn: async () => [failing],
      alertFn,
    });
    return alertFn;
  };

  it("alerts on the morning of the miss, not again the next day", async () => {
    const alertFn = await run("2027-02-22T07:10:05Z");
    expect(alertFn.mock.calls[0][0].summary).toContain(
      "user 7 (camden): last 3 reminders not delivered"
    );
    // Vercel may start the next run up to an hour earlier in the hour.
    expect(await run("2027-02-23T07:00:00Z")).not.toHaveBeenCalled();
  });

  it("includes a miss found by the evening check", async () => {
    failing.lastCheckedAt = new Date("2027-02-21T20:00:00Z");
    expect(await run("2027-02-22T07:59:00Z")).toHaveBeenCalledTimes(1);
  });

  it("stays quiet outside live mode", async () => {
    process.env.SMS_MODE = "dry-run";
    expect(await run("2027-02-22T07:10:05Z")).not.toHaveBeenCalled();
  });
});
