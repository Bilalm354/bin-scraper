import { normalizeUkPostcode } from "../normalize";
import registryJson from "./ukCouncilsRegistry.json";

export type ProviderMode = "api" | "ics" | "ukbcd" | "recurrence";

export interface CouncilEntry {
  councilSlug: string;
  name: string;
  onsCode: string | null;
  ukbcdModule: string | null;
  defaultUrl: string;
  urlTemplate: string | null;
  requiresPostcode: boolean;
  requiresHouseNumber: boolean;
  requiresUprn: boolean;
  requiresWebDriver: boolean;
  skipGetUrl: boolean;
  providerMode: ProviderMode;
}

const councils: CouncilEntry[] = registryJson as CouncilEntry[];

const bySlug = new Map<string, CouncilEntry>();
const byOnsCode = new Map<string, CouncilEntry>();
const byNormalizedName = new Map<string, CouncilEntry>();

function normalizeCouncilName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/\b(london borough of|royal borough of|city of|metropolitan borough of|borough of)\b/g, " ")
    .replace(/\b(city council|borough council|district council|county council|county borough council|metropolitan borough council|city and county|council|mbc|bc|dc|cc|city|borough)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

for (const entry of councils) {
  bySlug.set(entry.councilSlug, entry);
  if (entry.onsCode) {
    byOnsCode.set(entry.onsCode.toUpperCase(), entry);
  }
  const norm = normalizeCouncilName(entry.name);
  if (norm && !byNormalizedName.has(norm)) {
    byNormalizedName.set(norm, entry);
  }
}

export function getAllCouncils(): CouncilEntry[] {
  return councils;
}

export function findCouncilBySlug(slug: string): CouncilEntry | null {
  const clean = slug.trim().toLowerCase();
  return bySlug.get(clean) ?? null;
}

export function findCouncilByOnsCode(onsCode: string): CouncilEntry | null {
  const clean = onsCode.trim().toUpperCase();
  return byOnsCode.get(clean) ?? null;
}

export function findCouncilByName(name: string): CouncilEntry | null {
  const norm = normalizeCouncilName(name);
  if (!norm) return null;
  return byNormalizedName.get(norm) ?? null;
}

export function findCouncilByLegacyWebsite(
  websiteUrl: string | null | undefined
): CouncilEntry | null {
  if (!websiteUrl) return null;
  const lower = websiteUrl.toLowerCase();
  if (lower.includes("boston.gov.uk")) return findCouncilBySlug("boston");
  if (lower.includes("sthelens.gov.uk")) return findCouncilBySlug("st-helens");
  if (lower.includes("southoxon.gov.uk"))
    return findCouncilBySlug("south-oxfordshire");
  if (lower.includes("camden.gov.uk")) return findCouncilBySlug("camden");

  try {
    const targetHost = new URL(websiteUrl).hostname.toLowerCase();
    return (
      councils.find((c) => {
        try {
          return new URL(c.defaultUrl).hostname.toLowerCase() === targetHost;
        } catch {
          return false;
        }
      }) ?? null
    );
  } catch {
    return null;
  }
}

export interface PostcodeLookupResult {
  normalizedPostcode: string;
  adminDistrict: string | null;
  adminDistrictCode: string | null;
  council: CouncilEntry | null;
}

export async function lookupCouncilByPostcode(
  rawPostcode: string
): Promise<PostcodeLookupResult> {
  const normalizedPostcode = normalizeUkPostcode(rawPostcode);
  const url = `https://api.postcodes.io/postcodes/${encodeURIComponent(
    normalizedPostcode
  )}`;

  const response = await fetch(url, {
    headers: { Accept: "application/json" },
  });

  if (response.status === 404) {
    throw new Error(`UK postcode not found: ${normalizedPostcode}`);
  }
  if (!response.ok) {
    throw new Error(
      `postcodes.io responded with ${response.status} ${response.statusText}`
    );
  }

  const data = (await response.json()) as {
    status: number;
    result?: {
      admin_district?: string | null;
      codes?: {
        admin_district?: string | null;
      };
    };
  };

  const adminDistrict = data.result?.admin_district ?? null;
  const adminDistrictCode = data.result?.codes?.admin_district ?? null;

  let council: CouncilEntry | null = null;
  if (adminDistrictCode) {
    council = findCouncilByOnsCode(adminDistrictCode);
  }
  if (!council && adminDistrict) {
    council = findCouncilByName(adminDistrict);
  }

  return {
    normalizedPostcode,
    adminDistrict,
    adminDistrictCode,
    council,
  };
}
