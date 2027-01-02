import { countWeek, postWeeklySummary, type WeekRow } from "./weeklySummary";

const row = (
  userId: number,
  status: string,
  deliveryStatus: string | null = null,
  collectionDate = "2027-01-02"
): WeekRow => ({
  userId,
  councilSlug: "boston",
  collectionDate,
  status,
  deliveryStatus,
});

const rows = [
  row(1, "sent", "delivered"),
  // Failed, then arrived on the second try.
  row(2, "failed"),
  row(2, "sent", "delivered"),
  row(3, "sent"),
  row(4, "failed"),
  // Neither try arrived.
  row(5, "failed", "not_delivered"),
  row(5, "sent", "not_delivered"),
  // The same person, another collection.
  row(1, "sent", "pending", "2027-01-04"),
];

it("counts reminders, not attempts", () => {
  expect(countWeek(rows)).toEqual({
    due: 6,
    delivered: 2,
    waiting: 2,
    missed: [
      { userId: 4, councilSlug: "boston" },
      { userId: 5, councilSlug: "boston" },
    ],
  });
});

describe("postWeeklySummary", () => {
  const originalEnv = process.env;
  beforeEach(() => {
    process.env = { ...originalEnv, SMS_MODE: "live", VOODOO_SMS_API_KEY: "k" };
  });
  afterEach(() => {
    process.env = originalEnv;
  });

  const run = async (now: string) => {
    const postFn = jest.fn(async () => ({ sent: true }));
    await postWeeklySummary({
      now: new Date(now),
      loadRows: async () => rows,
      creditsText: async () => "666 (about 175 days)",
      postFn,
    });
    return postFn;
  };

  it("posts on Mondays only", async () => {
    expect(await run("2027-01-05T07:30:00Z")).not.toHaveBeenCalled();
    const postFn = await run("2027-01-04T07:30:00Z");
    expect(postFn).toHaveBeenCalledTimes(1);
    expect(postFn).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "info",
        summary: "Missed: user 4 (boston), user 5 (boston).",
      })
    );
  });

  it("stays quiet outside live mode", async () => {
    process.env.SMS_MODE = "dry-run";
    expect(await run("2027-01-04T07:30:00Z")).not.toHaveBeenCalled();
  });
});
