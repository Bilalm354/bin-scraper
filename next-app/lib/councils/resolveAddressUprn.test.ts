import {
  lookupAddressesByPostcode,
  matchAddressByHouseNumber,
  type OsAddressCandidate,
} from "./resolveAddressUprn";

describe("resolveAddressUprn", () => {
  const originalEnv = process.env;
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.OS_PLACES_API_KEY;
    jest.restoreAllMocks();
  });

  afterAll(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
  });

  it("returns [] cleanly when OS_PLACES_API_KEY is unset", async () => {
    const mockFetch = jest.fn();
    global.fetch = mockFetch as unknown as typeof fetch;

    const result = await lookupAddressesByPostcode("BS13 7AA");
    expect(result).toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("parses OS Places DPA candidates and matches by house number and street", async () => {
    process.env.OS_PLACES_API_KEY = "os-test-key";
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        results: [
          {
            DPA: {
              UPRN: "100040001",
              ADDRESS: "14, HIGH STREET, BRISTOL, BS13 7AA",
              BUILDING_NUMBER: "14",
              THOROUGHFARE_NAME: "HIGH STREET",
              POST_TOWN: "BRISTOL",
              POSTCODE: "BS13 7AA",
            },
          },
          {
            DPA: {
              UPRN: "100040002",
              ADDRESS: "FLAT 2, 14, HIGH STREET, BRISTOL, BS13 7AA",
              SUB_BUILDING_NAME: "FLAT 2",
              BUILDING_NUMBER: "14",
              THOROUGHFARE_NAME: "HIGH STREET",
              POST_TOWN: "BRISTOL",
              POSTCODE: "BS13 7AA",
            },
          },
        ],
      }),
    });
    global.fetch = mockFetch as unknown as typeof fetch;

    const candidates = await lookupAddressesByPostcode("bs137aa");
    expect(candidates).toHaveLength(2);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = mockFetch.mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(calledUrl).not.toContain("key=");
    expect(calledInit).toEqual({
      headers: {
        Accept: "application/json",
        key: "os-test-key",
      },
    });

    const matched = matchAddressByHouseNumber(candidates, {
      houseNumber: "14",
      street: "High Street",
    });
    expect(matched?.uprn).toBe("100040001");
    expect(matched?.city).toBe("BRISTOL");

    const flatMatch = matchAddressByHouseNumber(
      [
        ...candidates,
        {
          uprn: "100040003",
          address: "FLAT 3, 14, HIGH STREET, BRISTOL, BS13 7AA",
          houseNumber: "FLAT 3, 14",
          street: "HIGH STREET",
          city: "BRISTOL",
          postcode: "BS13 7AA",
        },
      ] as OsAddressCandidate[],
      { houseNumber: "Flat 3, 14" }
    );
    expect(flatMatch?.uprn).toBe("100040003");
  });
});
