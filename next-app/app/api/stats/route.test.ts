/** @jest-environment node */
import { getPublicStats } from "@/lib/stats/getPublicStats";
import { GET } from "./route";

jest.mock("@/lib/stats/getPublicStats", () => ({ getPublicStats: jest.fn() }));
const mockStats = jest.mocked(getPublicStats);

const statsWith = (councils: number) => ({
  totals: { users: 21, messages: 40, bins: 60, councils },
  series: [],
});

describe("GET /api/stats", () => {
  it("returns the council and reminder counts and nothing else", async () => {
    mockStats.mockResolvedValue(statsWith(14));
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ councils: 14, reminders: 40 });
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=3600");
  });

  it.each([
    ["the stats cannot be loaded", null],
    ["there are no live councils", statsWith(0)],
  ])("answers 503, uncached, when %s", async (_name, stats) => {
    mockStats.mockResolvedValue(stats);
    const res = await GET();
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});
