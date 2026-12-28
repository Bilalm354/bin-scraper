import { fetchBristolCollections } from "./bristolProvider";
import { fetchCamdenCollections } from "./camdenApiProvider";
import { fetchIcsCollections } from "./icsProvider";
import { fetchMoleValleyCollections } from "./moleValleyProvider";
import { fetchRecurrenceCollections } from "./recurrenceProvider";
import type { NormalizedCollection, ProviderInput } from "./types";
import { fetchViaUkBinCollection } from "./ukBinCollectionProvider";

const NON_RETRYABLE_PATTERNS = [
  "disabled",
  "No active recurrence rules",
  "ICS URL is required",
  "UPRN is required",
  "not found",
  "Invalid",
];

function isNonRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return NON_RETRYABLE_PATTERNS.some((pattern) => msg.includes(pattern));
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  {
    maxAttempts = 3,
    baseDelayMs = 500,
    sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)),
  }: {
    maxAttempts?: number;
    baseDelayMs?: number;
    sleep?: (ms: number) => Promise<void>;
  } = {}
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt >= maxAttempts || isNonRetryableError(error)) {
        throw error;
      }
      await sleep(baseDelayMs * 2 ** (attempt - 1));
    }
  }
  throw lastError;
}

export async function fetchForAddress(
  input: ProviderInput,
  deps: {
    sleep?: (ms: number) => Promise<void>;
    maxAttempts?: number;
  } = {}
): Promise<NormalizedCollection[]> {
  const { council } = input;

  return withRetry(
    async () => {
      switch (council.providerMode) {
        case "recurrence":
          return fetchRecurrenceCollections({
            addressKey: input.addressKey,
            councilSlug: council.councilSlug,
            fromDate: input.fromDate,
          });
        case "api":
          if (council.councilSlug === "camden") {
            return fetchCamdenCollections({
              postcode: input.postcode,
              houseNumber: input.houseNumber,
              street: input.street,
              uprn: input.uprn,
              fromDate: input.fromDate,
            });
          }
          if (council.councilSlug === "city-of-bristol") {
            return fetchBristolCollections({
              uprn: input.uprn,
              fromDate: input.fromDate,
            });
          }
          if (council.councilSlug === "mole-valley") {
            return fetchMoleValleyCollections({
              postcode: input.postcode,
              uprn: input.uprn,
              fromDate: input.fromDate,
            });
          }
          return fetchViaUkBinCollection({
            council,
            postcode: input.postcode,
            houseNumber: input.houseNumber,
            uprn: input.uprn,
            fromDate: input.fromDate,
          });
        case "ics":
          if (!input.icsUrl) {
            throw new Error(
              `ICS URL is required for council "${council.councilSlug}"`
            );
          }
          return fetchIcsCollections({
            icsUrl: input.icsUrl,
            fromDate: input.fromDate,
          });
        case "ukbcd":
          return fetchViaUkBinCollection({
            council,
            postcode: input.postcode,
            houseNumber: input.houseNumber,
            uprn: input.uprn,
            fromDate: input.fromDate,
          });
      }
    },
    { maxAttempts: deps.maxAttempts ?? 3, sleep: deps.sleep }
  );
}
