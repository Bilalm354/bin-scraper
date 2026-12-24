import {
  findCouncilByLegacyWebsite,
  findCouncilByName,
  findCouncilByOnsCode,
  findCouncilBySlug,
  getAllCouncils,
  lookupCouncilByPostcode,
} from "./resolveCouncil";

describe("UK Councils Registry & Resolver", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("loads all councils and guarantees Boston uses recurrence without scraping", () => {
    const all = getAllCouncils();
    expect(all.length).toBeGreaterThan(300);

    const boston = findCouncilBySlug("boston");
    expect(boston).not.toBeNull();
    expect(boston?.providerMode).toBe("recurrence");
    expect(boston?.ukbcdModule).toBeNull();
    expect(boston?.onsCode).toBe("E07000136");

    const rochdale = findCouncilBySlug("rochdale");
    expect(rochdale).not.toBeNull();
    expect(rochdale?.providerMode).toBe("recurrence");
    expect(rochdale?.ukbcdModule).toBeNull();
    expect(rochdale?.requiresUprn).toBe(false);
    expect(rochdale?.onsCode).toBe("E08000005");

    const camden = findCouncilBySlug("camden");
    expect(camden?.providerMode).toBe("api");
    expect(camden?.requiresUprn).toBe(false);

    const pembrokeshire = findCouncilBySlug("pembrokeshire");
    expect(pembrokeshire?.requiresUprn).toBe(true);
    expect(pembrokeshire?.urlTemplate).toBe(
      "https://nearest.pembrokeshire.gov.uk/property/{uprn}"
    );
  });

  it("maps legacy CouncilWebsites URLs to canonical council slugs", () => {
    expect(
      findCouncilByLegacyWebsite(
        "https://www.boston.gov.uk/article/27449/Your-Waste-Collections"
      )?.councilSlug
    ).toBe("boston");
    expect(
      findCouncilByLegacyWebsite(
        "https://www.sthelens.gov.uk/article/3473/Check-your-collection-dates"
      )?.councilSlug
    ).toBe("st-helens");
    expect(
      findCouncilByLegacyWebsite(
        "https://eform.southoxon.gov.uk/ebase/BINZONE_DESKTOP.eb?SOVA_TAG=SOUTH"
      )?.councilSlug
    ).toBe("south-oxfordshire");
    expect(
      findCouncilByLegacyWebsite(
        "https://environmentservices.camden.gov.uk/property?"
      )?.councilSlug
    ).toBe("camden");
  });

  it("resolves council names across common UK authority naming prefixes/suffixes", () => {
    expect(findCouncilByName("London Borough of Camden")?.councilSlug).toBe(
      "camden"
    );
    expect(findCouncilByName("Boston Borough Council")?.councilSlug).toBe(
      "boston"
    );
    expect(findCouncilByName("City of Westminster")?.ukbcdModule).toBe(
      "WestminsterCityCouncil"
    );
    expect(findCouncilByOnsCode("E08000013")?.councilSlug).toBe("st-helens");
  });

  it("resolves council via postcodes.io using ONS admin_district code with name fallback", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        status: 200,
        result: {
          admin_district: "Boston",
          codes: { admin_district: "E07000136" },
        },
      }),
    }) as unknown as typeof fetch;

    const result = await lookupCouncilByPostcode("sw1a1aa");
    expect(result.normalizedPostcode).toBe("SW1A 1AA");
    expect(result.council?.councilSlug).toBe("boston");
    expect(result.council?.providerMode).toBe("recurrence");
  });

  it("throws descriptive error when postcode does not exist", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 404,
      statusText: "Not Found",
    }) as unknown as typeof fetch;

    await expect(lookupCouncilByPostcode("SW1A 1AA")).rejects.toThrow(
      "UK postcode not found"
    );
  });
});
