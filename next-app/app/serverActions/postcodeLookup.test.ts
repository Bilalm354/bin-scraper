const mockLookupCouncilByPostcode = jest.fn();
jest.mock("@/lib/councils/resolveCouncil", () => ({
  lookupCouncilByPostcode: (...args: unknown[]) =>
    mockLookupCouncilByPostcode(...args),
}));

const mockLookupAddressesByPostcode = jest.fn();
jest.mock("@/lib/councils/resolveAddressUprn", () => ({
  lookupAddressesByPostcode: (...args: unknown[]) =>
    mockLookupAddressesByPostcode(...args),
}));

const mockHasFreeCouncilAddressAdapter = jest.fn();
const mockIsBlockedCouncilAddressAdapter = jest.fn();
const mockLookupCouncilAddresses = jest.fn();
jest.mock("@/lib/councils/councilAddressAdapters", () => ({
  hasFreeCouncilAddressAdapter: (...args: unknown[]) =>
    mockHasFreeCouncilAddressAdapter(...args),
  isBlockedCouncilAddressAdapter: (...args: unknown[]) =>
    mockIsBlockedCouncilAddressAdapter(...args),
  lookupCouncilAddresses: (...args: unknown[]) =>
    mockLookupCouncilAddresses(...args),
}));

import { postcodeLookupAction } from "./postcodeLookup";

describe("postcodeLookupAction", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLookupAddressesByPostcode.mockResolvedValue([]);
    mockHasFreeCouncilAddressAdapter.mockReturnValue(false);
    mockIsBlockedCouncilAddressAdapter.mockReturnValue(false);
  });

  it("returns addressLookupBlocked=true for west-suffolk without calling lookupCouncilAddresses", async () => {
    mockLookupCouncilByPostcode.mockResolvedValue({
      normalizedPostcode: "IP33 3YU",
      adminDistrict: "West Suffolk",
      council: {
        councilSlug: "west-suffolk",
        name: "West Suffolk",
        providerMode: "ukbcd",
        requiresUprn: true,
      },
    });
    mockIsBlockedCouncilAddressAdapter.mockImplementation(
      (slug: string) => slug === "west-suffolk"
    );

    const res = await postcodeLookupAction("ip333yu");

    expect(mockLookupCouncilAddresses).not.toHaveBeenCalled();
    expect(res).toEqual({
      ok: true,
      normalizedPostcode: "IP33 3YU",
      councilName: "West Suffolk",
      councilSlug: "west-suffolk",
      supportLevel: "auto",
      requiresUprn: true,
      addressSource: "none",
      addressLookupBlocked: true,
      addresses: [],
    });
  });

  it("returns addressLookupBlocked=true and recurrence support for rochdale without calling lookupCouncilAddresses", async () => {
    mockLookupCouncilByPostcode.mockResolvedValue({
      normalizedPostcode: "OL16 1XU",
      adminDistrict: "Rochdale",
      council: {
        councilSlug: "rochdale",
        name: "Rochdale",
        providerMode: "recurrence",
        requiresUprn: false,
      },
    });
    mockIsBlockedCouncilAddressAdapter.mockImplementation(
      (slug: string) => slug === "rochdale"
    );

    const res = await postcodeLookupAction("ol16 1xu");

    expect(mockLookupCouncilAddresses).not.toHaveBeenCalled();
    expect(res).toEqual({
      ok: true,
      normalizedPostcode: "OL16 1XU",
      councilName: "Rochdale",
      councilSlug: "rochdale",
      supportLevel: "recurrence",
      requiresUprn: false,
      addressSource: "none",
      addressLookupBlocked: true,
      addresses: [],
    });
  });

  it("returns council candidates and addressLookupBlocked=false for a working adapter", async () => {
    mockLookupCouncilByPostcode.mockResolvedValue({
      normalizedPostcode: "LE1 2NA",
      adminDistrict: "Leicester",
      council: {
        councilSlug: "leicester",
        name: "Leicester",
        providerMode: "ukbcd",
        requiresUprn: true,
      },
    });
    mockHasFreeCouncilAddressAdapter.mockReturnValue(true);
    mockLookupCouncilAddresses.mockResolvedValue([
      {
        uprn: "002465080586",
        address: "1 KASHMIR ROAD, LEICESTER, LE1 2NA",
        houseNumber: "1",
        street: "KASHMIR ROAD",
        city: "Leicester",
        postcode: "LE1 2NA",
      },
    ]);

    const res = await postcodeLookupAction("LE1 2NA");

    expect(mockLookupCouncilAddresses).toHaveBeenCalledWith(
      "leicester",
      "LE1 2NA"
    );
    expect(res).toEqual({
      ok: true,
      normalizedPostcode: "LE1 2NA",
      councilName: "Leicester",
      councilSlug: "leicester",
      supportLevel: "auto",
      requiresUprn: true,
      addressSource: "council",
      addressLookupBlocked: false,
      addresses: [
        {
          uprn: "002465080586",
          label: "1 KASHMIR ROAD, LEICESTER, LE1 2NA",
          houseNumber: "1",
          street: "KASHMIR ROAD",
        },
      ],
    });
  });

  it("falls back to addressSource=none when a working adapter rejects", async () => {
    mockLookupCouncilByPostcode.mockResolvedValue({
      normalizedPostcode: "LE1 2NA",
      adminDistrict: "Leicester",
      council: {
        councilSlug: "leicester",
        name: "Leicester",
        providerMode: "ukbcd",
        requiresUprn: true,
      },
    });
    mockHasFreeCouncilAddressAdapter.mockReturnValue(true);
    mockLookupCouncilAddresses.mockRejectedValue(new Error("Upstream 503"));

    const res = await postcodeLookupAction("LE1 2NA");

    expect(res).toEqual({
      ok: true,
      normalizedPostcode: "LE1 2NA",
      councilName: "Leicester",
      councilSlug: "leicester",
      supportLevel: "auto",
      requiresUprn: true,
      addressSource: "none",
      addressLookupBlocked: false,
      addresses: [],
    });
  });
});
