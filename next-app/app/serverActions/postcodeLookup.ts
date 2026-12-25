"use server";

import {
  hasFreeCouncilAddressAdapter,
  isBlockedCouncilAddressAdapter,
  lookupCouncilAddresses,
} from "@/lib/councils/councilAddressAdapters";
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
  addressSource: "council" | "os_places" | "none";
  addressLookupBlocked: boolean;
  addresses: PostcodeAddressOption[];
}

export async function postcodeLookupAction(
  rawPostcode: string
): Promise<PostcodeLookupResponse | { ok: false; error: string }> {
  const normalized = tryNormalizeUkPostcode(rawPostcode);
  if (!normalized) {
    return {
      ok: false,
      error: "Enter a valid UK postcode (e.g. SW1A 1AA).",
    };
  }

  try {
    const result = await lookupCouncilByPostcode(normalized);
    const councilSlug = result.council?.councilSlug ?? null;

    let addressSource: "council" | "os_places" | "none" = "none";
    let candidates =
      councilSlug && hasFreeCouncilAddressAdapter(councilSlug)
        ? await lookupCouncilAddresses(councilSlug, normalized).catch(() => [])
        : [];

    if (candidates.length > 0) {
      addressSource = "council";
    } else {
      const osCandidates = await lookupAddressesByPostcode(normalized).catch(
        () => []
      );
      if (osCandidates.length > 0) {
        candidates = osCandidates;
        addressSource = "os_places";
      }
    }

    const addresses: PostcodeAddressOption[] = candidates.map((addr) => ({
      uprn: addr.uprn,
      label: addr.address,
      houseNumber: addr.houseNumber,
      street: addr.street,
    }));

    const addressLookupBlocked =
      addresses.length === 0 && isBlockedCouncilAddressAdapter(councilSlug);

    if (!result.council) {
      return {
        ok: true,
        normalizedPostcode: result.normalizedPostcode,
        councilName: result.adminDistrict,
        councilSlug: null,
        supportLevel: "coming_soon",
        requiresUprn: false,
        addressSource,
        addressLookupBlocked: false,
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
      addressSource,
      addressLookupBlocked,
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
