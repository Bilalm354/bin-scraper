const mockWhere = jest.fn();
const mockValues = jest.fn();
jest.mock("@/db", () => ({
  db: {
    select: () => ({ from: () => ({ where: mockWhere }) }),
    insert: () => ({ values: mockValues }),
  },
}));

import { MAX_VISITS_SAVED_PER_HOUR, recordVisit } from "./siteVisits";
import { summariseSources } from "./sourceSummary";

const visit = { source: "linkedin", referrerHost: null, landingPath: "/" };
const PHONE = "Mozilla/5.0 (iPhone) Mobile";

describe("recordVisit", () => {
  beforeEach(() => jest.clearAllMocks());

  it("saves the visit with the kind of device", async () => {
    mockWhere.mockResolvedValue([{ value: 0 }]);
    await recordVisit(visit, PHONE);
    expect(mockValues).toHaveBeenCalledWith({ ...visit, device: "mobile" });
  });

  it("saves nothing for bots or past the hourly limit", async () => {
    mockWhere.mockResolvedValue([{ value: MAX_VISITS_SAVED_PER_HOUR }]);
    await recordVisit(visit, PHONE);
    await recordVisit(visit, "Googlebot/2.1");
    expect(mockValues).not.toHaveBeenCalled();
  });
});

it("puts sign-ups next to visits and skips users with no source", () => {
  expect(
    summariseSources(
      [
        { source: "google", visits: 9 },
        { source: "linkedin", visits: 4 },
      ],
      ["linkedin", null, "neighbour"]
    )
  ).toEqual([
    { source: "linkedin", visits: 4, signUps: 1 },
    { source: "neighbour", visits: 0, signUps: 1 },
    { source: "google", visits: 9, signUps: 0 },
  ]);
});
