import type { CouncilEntry } from "../councils/resolveCouncil";
import { fetchViaUkBinCollection } from "./ukBinCollectionProvider";

const stHelensCouncil: CouncilEntry = {
  councilSlug: "st-helens",
  name: "St. Helens",
  onsCode: "E08000013",
  ukbcdModule: "StHelensBC",
  defaultUrl: "https://www.sthelens.gov.uk/",
  urlTemplate: null,
  requiresPostcode: true,
  requiresHouseNumber: true,
  requiresUprn: false,
  requiresWebDriver: true,
  skipGetUrl: true,
  providerMode: "ukbcd",
};

const pembrokeshireCouncil: CouncilEntry = {
  councilSlug: "pembrokeshire",
  name: "Pembrokeshire",
  onsCode: "W06000009",
  ukbcdModule: "PembrokeshireCountyCouncil",
  defaultUrl: "https://nearest.pembrokeshire.gov.uk",
  urlTemplate: "https://nearest.pembrokeshire.gov.uk/property/{uprn}",
  requiresPostcode: false,
  requiresHouseNumber: false,
  requiresUprn: true,
  requiresWebDriver: false,
  skipGetUrl: false,
  providerMode: "ukbcd",
};

const bostonCouncil: CouncilEntry = {
  councilSlug: "boston",
  name: "Boston",
  onsCode: "E07000136",
  ukbcdModule: null,
  defaultUrl: "https://www.boston.gov.uk/findwastecollections",
  urlTemplate: null,
  requiresPostcode: true,
  requiresHouseNumber: true,
  requiresUprn: false,
  requiresWebDriver: false,
  skipGetUrl: true,
  providerMode: "recurrence",
};

const rochdaleCouncil: CouncilEntry = {
  councilSlug: "rochdale",
  name: "Rochdale",
  onsCode: "E08000005",
  ukbcdModule: "RochdaleCouncil",
  defaultUrl: "https://www.rochdale.gov.uk/bins-recycling/bins-collected",
  urlTemplate: null,
  requiresPostcode: true,
  requiresHouseNumber: true,
  requiresUprn: false,
  requiresWebDriver: false,
  skipGetUrl: true,
  providerMode: "recurrence",
};

describe("ukBinCollectionProvider", () => {
  it("refuses to run Python scraper for Boston", async () => {
    const fakeRunner = jest.fn();
    await expect(
      fetchViaUkBinCollection(
        {
          council: bostonCouncil,
          postcode: "SW1A 1AA",
          houseNumber: "1",
        },
        fakeRunner
      )
    ).rejects.toThrow("disabled");
    expect(fakeRunner).not.toHaveBeenCalled();
  });

  it("refuses to run Python scraper for Rochdale", async () => {
    const fakeRunner = jest.fn();
    await expect(
      fetchViaUkBinCollection(
        {
          council: rochdaleCouncil,
          postcode: "OL16 1XU",
          houseNumber: "1",
        },
        fakeRunner
      )
    ).rejects.toThrow("disabled");
    expect(fakeRunner).not.toHaveBeenCalled();
  });

  it("requires UPRN and formats urlTemplate for path-UPRN councils like Pembrokeshire", async () => {
    const fakeRunner = jest.fn().mockResolvedValue({
      stdout: JSON.stringify({
        ok: true,
        collections: [
          {
            collectionDate: "2026-12-17",
            binTypes: ["Food Caddy"],
          },
        ],
      }),
      stderr: "",
    });

    await expect(
      fetchViaUkBinCollection(
        {
          council: pembrokeshireCouncil,
          postcode: "SA37 0AA",
          houseNumber: "1",
        },
        fakeRunner
      )
    ).rejects.toThrow("UPRN is required");

    const res = await fetchViaUkBinCollection(
      {
        council: pembrokeshireCouncil,
        postcode: "SA37 0AA",
        houseNumber: "1",
        uprn: "100100278790",
        fromDate: "2026-12-10",
      },
      fakeRunner
    );

    const [, args] = fakeRunner.mock.calls[0];
    const urlIdx = args.indexOf("--url");
    expect(args[urlIdx + 1]).toBe(
      "https://nearest.pembrokeshire.gov.uk/property/100100278790"
    );
    expect(res[0].collectionDate).toBe("2026-12-17");
  });

  it("parses worker JSON output into NormalizedCollection[]", async () => {
    const fakeRunner = jest.fn().mockResolvedValue({
      stdout: JSON.stringify({
        ok: true,
        collections: [
          {
            collectionDate: "2026-12-16",
            binTypes: ["Brown Bin", "Recycling Bag"],
          },
        ],
      }),
      stderr: "",
    });

    const result = await fetchViaUkBinCollection(
      {
        council: stHelensCouncil,
        postcode: "WA10 1AA",
        houseNumber: "15",
        fromDate: "2026-12-10",
      },
      fakeRunner
    );

    expect(fakeRunner).toHaveBeenCalledTimes(1);
    const [, args] = fakeRunner.mock.calls[0];
    expect(args).toContain("--module");
    expect(args).toContain("StHelensBC");
    expect(args).toContain("--local-browser");
    expect(result).toEqual([
      {
        collectionDate: "2026-12-16",
        binTypes: ["Brown Bin", "Recycling Bag"],
        source: "ukbcd",
      },
    ]);
  });

  it("propagates worker error JSON when worker exits non-zero", async () => {
    const workerError = Object.assign(new Error("Command failed"), {
      stdout: JSON.stringify({
        ok: false,
        error: "RuntimeError: Address not found",
        collections: [],
      }),
    });

    const fakeRunner = jest.fn().mockRejectedValue(workerError);

    await expect(
      fetchViaUkBinCollection(
        {
          council: stHelensCouncil,
          postcode: "WA10 1AA",
          houseNumber: "999",
        },
        fakeRunner
      )
    ).rejects.toThrow("Address not found");
  });
});
