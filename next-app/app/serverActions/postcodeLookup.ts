"use server";

import { lookupCouncilByPostcode } from "@/lib/councils/resolveCouncil";
import { tryNormalizeUkPostcode } from "@/lib/normalize";

export type CouncilSupportLevel = "auto" | "recurrence" | "coming_soon";

export interface PostcodeLookupResponse {
  ok: true;
  normalizedPostcode: string;
  councilName: string | null;
  councilSlug: string | null;
  supportLevel: CouncilSupportLevel;
  requiresUprn: boolean;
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
    if (!result.council) {
      return {
        ok: true,
        normalizedPostcode: result.normalizedPostcode,
        councilName: result.adminDistrict,
        councilSlug: null,
        supportLevel: "coming_soon",
        requiresUprn: false,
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
