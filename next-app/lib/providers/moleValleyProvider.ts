import {
  fetchMoleValleyProperties,
  type FeedGet,
} from "../councils/moleValleyFeed";
import { normalizeUkPostcode } from "../normalize";
import { mergeSameDayCollections, type NormalizedCollection } from "./types";

/**
 * Reads "<strong>Food Waste</strong><p>Next collection - (Wed) 30/12/2026</p>"
 * pairs from the bins panel. Textiles and small electricals are left out: they
 * are optional extras taken on every visit, not a bin to put out.
 */
export function parseMoleValleyBins(
  html: string
): Array<{ collectionDate: string; binType: string }> {
  const start = html.search(/<h2>\s*Bins and Recycling\s*<\/h2>/i);
  if (start === -1) return [];
  const rest = html.slice(start).replace(/<!--[\s\S]*?-->/g, "");
  const end = rest.search(/<h4>|<div class="panel">/i);
  const panel = end === -1 ? rest : rest.slice(0, end);

  const rows =
    /<strong>([^<]+)<\/strong>\s*<p>\s*Next collection[^<]*<strong>[^<]*?(\d{2})\/(\d{2})\/(\d{4})/gi;
  return Array.from(panel.matchAll(rows), ([, binType, day, month, year]) => ({
    collectionDate: `${year}-${month}-${day}`,
    binType: binType.trim(),
  }));
}

export async function fetchMoleValleyCollections(
  {
    postcode,
    uprn,
    fromDate = new Date().toISOString().slice(0, 10),
  }: {
    postcode: string;
    uprn?: string | null;
    fromDate?: string;
  },
  get?: FeedGet
): Promise<NormalizedCollection[]> {
  const cleanUprn = uprn?.trim();
  if (!cleanUprn) {
    throw new Error('UPRN is required for council "mole-valley"');
  }

  const properties = await fetchMoleValleyProperties(
    normalizeUkPostcode(postcode),
    get
  );
  // Never fall back to a neighbour: homes in one postcode can differ.
  const property = properties.find((p) => p.uprn === cleanUprn);
  if (!property) {
    throw new Error("Mole Valley property not found for the saved UPRN");
  }

  const merged = mergeSameDayCollections(
    parseMoleValleyBins(property.html).filter(
      (c) => c.collectionDate >= fromDate
    ),
    "api"
  );
  if (merged.length === 0) {
    throw new Error("Mole Valley returned no upcoming collection dates");
  }
  return merged;
}
