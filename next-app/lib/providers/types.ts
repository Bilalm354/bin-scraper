import type { CouncilEntry } from "../councils/resolveCouncil";

export type CollectionSource = "api" | "ics" | "ukbcd" | "recurrence";

export interface NormalizedCollection {
  /** ISO calendar date in YYYY-MM-DD */
  collectionDate: string;
  binTypes: string[];
  source: CollectionSource;
}

export interface ProviderInput {
  addressKey: string;
  council: CouncilEntry;
  postcode: string;
  houseNumber: string;
  street?: string | null;
  city?: string | null;
  uprn?: string | null;
  icsUrl?: string | null;
  /** Optional YYYY-MM-DD lower bound (defaults to today in UTC) */
  fromDate?: string;
}

export function mergeSameDayCollections(
  items: Array<{ collectionDate: string; binType: string }>,
  source: CollectionSource
): NormalizedCollection[] {
  const grouped = new Map<string, Set<string>>();

  for (const item of items) {
    const cleanDate = item.collectionDate.trim();
    const cleanType = item.binType.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate) || !cleanType) {
      continue;
    }
    const set = grouped.get(cleanDate) ?? new Set<string>();
    set.add(cleanType);
    grouped.set(cleanDate, set);
  }

  return Array.from(grouped.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([collectionDate, types]) => ({
      collectionDate,
      binTypes: Array.from(types).sort((a, b) => a.localeCompare(b)),
      source,
    }));
}
