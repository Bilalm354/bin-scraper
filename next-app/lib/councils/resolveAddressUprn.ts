import { getAddressLookupEnv } from "../env";
import { normalizeUkPostcode, stripInvisibleChars } from "../normalize";

export interface OsAddressCandidate {
  uprn: string;
  address: string;
  houseNumber: string;
  street: string;
  city: string;
  postcode: string;
}

interface OsPlacesDpaRecord {
  UPRN?: string;
  ADDRESS?: string;
  SUB_BUILDING_NAME?: string;
  BUILDING_NAME?: string;
  BUILDING_NUMBER?: string;
  THOROUGHFARE_NAME?: string;
  DEPENDENT_THOROUGHFARE_NAME?: string;
  POST_TOWN?: string;
  POSTCODE?: string;
}

function buildHouseLabel(dpa: OsPlacesDpaRecord): string {
  const parts = [
    dpa.SUB_BUILDING_NAME,
    dpa.BUILDING_NAME,
    dpa.BUILDING_NUMBER,
  ]
    .map((p) => p?.trim())
    .filter(Boolean);
  return parts.join(", ");
}

export async function lookupAddressesByPostcode(
  rawPostcode: string
): Promise<OsAddressCandidate[]> {
  const { osPlacesApiKey } = getAddressLookupEnv();
  if (!osPlacesApiKey) {
    return [];
  }

  const normalized = normalizeUkPostcode(rawPostcode);
  const url = new URL("https://api.os.uk/search/places/v1/postcode");
  url.searchParams.set("postcode", normalized);
  url.searchParams.set("dataset", "DPA");
  url.searchParams.set("maxresults", "100");
  url.searchParams.set("key", osPlacesApiKey);

  const response = await fetch(url.toString(), {
    headers: { Accept: "application/json" },
  });

  if (response.status === 404) {
    return [];
  }
  if (!response.ok) {
    throw new Error(
      `OS Places API responded with HTTP ${response.status} ${response.statusText}`
    );
  }

  const data = (await response.json()) as {
    results?: Array<{ DPA?: OsPlacesDpaRecord }>;
  };

  const candidates: OsAddressCandidate[] = [];
  for (const row of data.results ?? []) {
    const dpa = row.DPA;
    if (!dpa?.UPRN || !dpa.ADDRESS) continue;
    const houseNumber = buildHouseLabel(dpa);
    const street =
      dpa.THOROUGHFARE_NAME?.trim() ||
      dpa.DEPENDENT_THOROUGHFARE_NAME?.trim() ||
      "";
    const city = dpa.POST_TOWN?.trim() || "";
    candidates.push({
      uprn: String(dpa.UPRN).trim(),
      address: dpa.ADDRESS.trim(),
      houseNumber,
      street,
      city,
      postcode: dpa.POSTCODE?.trim() || normalized,
    });
  }

  return candidates;
}

export function matchAddressByHouseNumber(
  candidates: OsAddressCandidate[],
  { houseNumber, street }: { houseNumber: string; street?: string | null }
): OsAddressCandidate | null {
  if (candidates.length === 0) return null;

  const targetHouse = stripInvisibleChars(houseNumber).toUpperCase();
  const targetStreet = street ? stripInvisibleChars(street).toUpperCase() : "";
  if (!targetHouse) return null;

  if (targetStreet) {
    const exactStreet = candidates.find(
      (c) =>
        c.houseNumber.toUpperCase() === targetHouse &&
        c.street.toUpperCase().includes(targetStreet)
    );
    if (exactStreet) return exactStreet;
  }

  const exactHouseMatches = candidates.filter(
    (c) => c.houseNumber.toUpperCase() === targetHouse
  );
  if (exactHouseMatches.length === 1) {
    return exactHouseMatches[0];
  }
  if (exactHouseMatches.length > 1 && targetStreet) {
    const narrow = exactHouseMatches.find((c) =>
      c.address.toUpperCase().includes(targetStreet)
    );
    if (narrow) return narrow;
  }

  const prefixMatches = candidates.filter((c) => {
    const upperAddr = c.address.toUpperCase();
    return (
      upperAddr.startsWith(`${targetHouse} `) ||
      upperAddr.startsWith(`${targetHouse},`)
    );
  });
  if (prefixMatches.length === 1) {
    return prefixMatches[0];
  }

  return null;
}
