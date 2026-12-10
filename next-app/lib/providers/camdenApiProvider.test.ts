import { fetchCamdenCollections, matchCamdenProperty } from "./camdenApiProvider";

describe("camdenApiProvider", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("matches property by UPRN, house number + street, or flat name", () => {
    const props = [
      { id: 101, uprn: "5063139", name: "27 CAMDEN ROAD, LONDON" },
      { id: 102, uprn: "5063140", name: "FLAT 2, 27 CAMDEN ROAD, LONDON" },
      { id: 103, uprn: "5063141", name: "27 HIGH STREET, LONDON" },
    ];

    expect(matchCamdenProperty(props, { uprn: "5063140" })).toBe("102");
    expect(
      matchCamdenProperty(props, { houseNumber: "27", street: "High Street" })
    ).toBe("103");
    expect(matchCamdenProperty(props, { houseNumber: "Flat 2" })).toBe("102");
  });

  it("fetches and groups same-day bins from Camden JSON API", async () => {
    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: [{ id: 101, uprn: "5063139", name: "27 CAMDEN ROAD, LONDON" }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          activeServices: [
            {
              serviceName: "Recycling",
              serviceSchedules: [
                { currentScheduledDate: "2026-12-10T00:00:00" }, // past
                { currentScheduledDate: "2026-12-17T00:00:00" },
              ],
            },
            {
              serviceName: "Food waste",
              serviceSchedules: [
                { currentScheduledDate: "2026-12-17T00:00:00" },
              ],
            },
            {
              serviceName: "Rubbish",
              serviceSchedules: [
                { currentScheduledDate: "2026-12-24T00:00:00" },
              ],
            },
          ],
        }),
      });

    global.fetch = mockFetch as unknown as typeof fetch;

    const result = await fetchCamdenCollections({
      postcode: "NW1 8QP",
      houseNumber: "27",
      fromDate: "2026-12-11",
    });

    expect(result).toEqual([
      {
        collectionDate: "2026-12-17",
        binTypes: ["Food waste", "Recycling"],
        source: "api",
      },
      {
        collectionDate: "2026-12-24",
        binTypes: ["Rubbish"],
        source: "api",
      },
    ]);
  });
});
