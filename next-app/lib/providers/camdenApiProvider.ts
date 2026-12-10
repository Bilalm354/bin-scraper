import { stripInvisibleChars } from "../normalize";
import {
  mergeSameDayCollections,
  type NormalizedCollection,
} from "./types";

const CAMDEN_API_BASE = "https://recyclingandrubbishcollections.camden.gov.uk/api";
const CAMDEN_COUNCIL_ID = "27";

interface CamdenProperty {
  id: string | number;
  uprn?: string | number;
  name?: string;
}

export function matchCamdenProperty(
  properties: CamdenProperty[],
  {
    uprn,
    houseNumber,
    street,
  }: { uprn?: string | null; houseNumber?: string | null; street?: string | null }
): string {
  if (uprn) {
    const cleanUprn = stripInvisibleChars(uprn);
    const byUprn = properties.find(
      (p) => p.uprn !== undefined && String(p.uprn) === cleanUprn
    );
    if (byUprn) {
      return String(byUprn.id);
    }
  }

  const houseNorm = houseNumber
    ? stripInvisibleChars(houseNumber).toUpperCase()
    : "";
  const streetNorm = street ? stripInvisibleChars(street).toUpperCase() : "";

  if (houseNorm) {
    if (streetNorm) {
      const exactStreetMatch = properties.find((p) => {
        const name = String(p.name ?? "").toUpperCase();
        return (
          (name.startsWith(`${houseNorm} `) ||
            name.startsWith(`${houseNorm},`)) &&
          name.includes(streetNorm)
        );
      });
      if (exactStreetMatch) return String(exactStreetMatch.id);
    }

    const startMatch = properties.find((p) => {
      const name = String(p.name ?? "").toUpperCase();
      return (
        name.startsWith(`${houseNorm} `) || name.startsWith(`${houseNorm},`)
      );
    });
    if (startMatch) return String(startMatch.id);

    const containsMatch = properties.find((p) =>
      String(p.name ?? "")
        .toUpperCase()
        .includes(houseNorm)
    );
    if (containsMatch) return String(containsMatch.id);

    throw new Error(`Camden property not found for "${houseNorm}"`);
  }

  if (properties.length === 0) {
    throw new Error("Camden property search returned no results");
  }

  return String(properties[0].id);
}

export async function fetchCamdenCollections({
  postcode,
  houseNumber,
  street,
  uprn,
  fromDate = new Date().toISOString().slice(0, 10),
}: {
  postcode: string;
  houseNumber: string;
  street?: string | null;
  uprn?: string | null;
  fromDate?: string;
}): Promise<NormalizedCollection[]> {
  const headers = { "Content-Type": "application/json" };

  const searchRes = await fetch(`${CAMDEN_API_BASE}/getPropertySearch`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      councilId: CAMDEN_COUNCIL_ID,
      searchQuery: postcode,
    }),
  });

  if (!searchRes.ok) {
    throw new Error(
      `Camden property search failed with HTTP ${searchRes.status}`
    );
  }

  const searchJson = (await searchRes.json()) as { data?: CamdenProperty[] };
  const properties = searchJson.data ?? [];
  if (properties.length === 0) {
    throw new Error("No properties found for Camden postcode");
  }

  const pointId = matchCamdenProperty(properties, {
    uprn,
    houseNumber,
    street,
  });

  const daysRes = await fetch(`${CAMDEN_API_BASE}/getCollectionDays`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      pointId,
      pointType: "PointAddress",
      councilId: CAMDEN_COUNCIL_ID,
    }),
  });

  if (!daysRes.ok) {
    throw new Error(
      `Camden collection days failed with HTTP ${daysRes.status}`
    );
  }

  const daysJson = (await daysRes.json()) as {
    activeServices?: Array<{
      serviceName?: string;
      serviceSchedules?: Array<{ currentScheduledDate?: string }>;
    }>;
  };

  if (!Array.isArray(daysJson.activeServices)) {
    throw new Error("Unexpected Camden API response format");
  }

  const rawItems: Array<{ collectionDate: string; binType: string }> = [];
  for (const service of daysJson.activeServices) {
    const binType = service.serviceName?.trim() || "Unknown";
    for (const sched of service.serviceSchedules ?? []) {
      const dateStr = sched.currentScheduledDate?.slice(0, 10);
      if (dateStr && dateStr >= fromDate) {
        rawItems.push({ collectionDate: dateStr, binType });
      }
    }
  }

  const merged = mergeSameDayCollections(rawItems, "api");
  if (merged.length === 0) {
    throw new Error("Camden returned no upcoming collection dates");
  }
  return merged;
}
