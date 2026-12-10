"use server";

import { lookupAddressesByPostcode } from "@/lib/councils/resolveAddressUprn";
import { lookupCouncilByPostcode } from "@/lib/councils/resolveCouncil";
import { tryNormalizeUkPostcode } from "@/lib/normalize";

export type CouncilSupportLevel = "auto" | "recurrence" | "coming_soon";

export interface PostcodeAddressOption {
  uprn: string;
  label: string;
  houseNumber: string;
  street: string;
}

export interface PostcodeLookupResponse {
  ok: true;
  normalizedPostcode: string;
  councilName: string | null;
  councilSlug: string | null;
  supportLevel: CouncilSupportLevel;
  requiresUprn: boolean;
  addresses: PostcodeAddressOption[];
}

export async function postcodeLookupAction(
  rawPostcode: string
): Promise<PostcodeLookupResponse | { ok: false; error: string }> {
  const normalized = tryNormalizeUkPostcode(rawPostcode);
  if (!normalized) {
    return {
      ok: false,
      error: "Enter a valid UK postcode (e.g. PE21 8RG).",
    };
  }

  try {
    const [result, osAddresses] = await Promise.all([
      lookupCouncilByPostcode(normalized),
      lookupAddressesByPostcode(normalized).catch(() => []),
    ]);

    const addresses: PostcodeAddressOption[] = osAddresses.map((addr) => ({
      uprn: addr.uprn,
      label: addr.address,
      houseNumber: addr.houseNumber,
      street: addr.street,
    }));

    if (!result.council) {
      return {
        ok: true,
        normalizedPostcode: result.normalizedPostcode,
        councilName: result.adminDistrict,
        councilSlug: null,
        supportLevel: "coming_soon",
        requiresUprn: false,
        addresses,
      };
    }

    return {
      ok: true,
      normalizedPostcode: result.normalizedPostcode,
      councilName: result.council.name,
      councilSlug: result.council.councilSlug,
      supportLevel:
        result.council.providerMode === "recurrence" ? "recurrence" : "auto",
      requiresUprn: result.council.requiresUprn,
      addresses,
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Unable to look up postcode right now.",
    };
  }
}
