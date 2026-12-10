import type { CouncilEntry } from "../councils/resolveCouncil";
import { fetchViaUkBinCollection } from "./ukBinCollectionProvider";

const stHelensCouncil: CouncilEntry = {
  councilSlug: "st-helens",
  name: "St. Helens",
  onsCode: "E08000013",
  ukbcdModule: "StHelensBC",
  defaultUrl: "https://www.sthelens.gov.uk/",
  requiresPostcode: true,
  requiresHouseNumber: true,
  requiresUprn: false,
  requiresWebDriver: true,
  skipGetUrl: true,
  providerMode: "ukbcd",
};

const bostonCouncil: CouncilEntry = {
  councilSlug: "boston",
  name: "Boston",
  onsCode: "E07000136",
  ukbcdModule: null,
  defaultUrl: "https://www.boston.gov.uk/findwastecollections",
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
          postcode: "PE21 8RG",
          houseNumber: "1",
        },
        fakeRunner
      )
    ).rejects.toThrow("disabled");
    expect(fakeRunner).not.toHaveBeenCalled();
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
