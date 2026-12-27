import { diffDaysIso } from "../schedules/recurrenceEngine";
import { mergeSameDayCollections, type NormalizedCollection } from "./types";

/**
 * Bristol's public "Find your bin collection day" form. It replaced the API
 * the uk-bin-collection module still calls, which has answered 404 since
 * 27 Dec 2026.
 */
const FINDER_URL = "https://waste.bristol.gov.uk/collection-day-finder";
const REQUEST_TIMEOUT_MS = 20_000;

const DAYS = "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" ");
const MONTHS =
  "January February March April May June July August September October November December".split(
    " "
  );

/**
 * The page writes "Monday 4 January" with no year. The weekday tells us which
 * year is meant: one date never falls on the same weekday in the years either
 * side of it.
 */
export function resolveYearlessDate(text: string, fromDate: string): string {
  const match = text.trim().match(/^([A-Z][a-z]+) (\d{1,2}) ([A-Z][a-z]+)$/);
  const weekday = match ? DAYS.indexOf(match[1]) : -1;
  const month = match ? MONTHS.indexOf(match[3]) : -1;
  if (match && weekday !== -1 && month !== -1) {
    const day = Number(match[2]);
    const thisYear = Number(fromDate.slice(0, 4));
    const candidates = [thisYear - 1, thisYear, thisYear + 1]
      .map((year) => new Date(Date.UTC(year, month, day)))
      .filter((d) => d.getUTCMonth() === month && d.getUTCDay() === weekday)
      .map((d) => d.toISOString().slice(0, 10))
      .sort(
        (a, b) =>
          Math.abs(diffDaysIso(a, fromDate)) - Math.abs(diffDaysIso(b, fromDate))
      );
    if (candidates.length > 0) return candidates[0];
  }
  throw new Error(`Bristol returned a date we cannot read: "${text.slice(0, 40)}"`);
}

export function parseBristolBins(
  html: string,
  fromDate: string
): Array<{ collectionDate: string; binType: string }> {
  const names = new Map(
    Array.from(
      html.matchAll(/id="(\w+)ContainerName"[^>]*>([^<]+)</g),
      ([, id, name]) => [id, name.trim()]
    )
  );
  return Array.from(
    html.matchAll(/id="(\w+)NextCollectionDate"[^>]*>([^<]*)</g)
  )
    // The council has no next date for this bin yet.
    .filter(([, , date]) => !/^(not available)?$/i.test(date.trim()))
    .map(([, id, date]) => {
      const binType = names.get(id);
      if (!binType) throw new Error("Bristol listed a date without a bin name");
      return { collectionDate: resolveYearlessDate(date, fromDate), binType };
    });
}

export async function fetchBristolCollections(
  {
    uprn,
    fromDate = new Date().toISOString().slice(0, 10),
  }: { uprn?: string | null; fromDate?: string },
  fetchImpl: typeof fetch = fetch
): Promise<NormalizedCollection[]> {
  const cleanUprn = uprn?.trim();
  if (!cleanUprn) {
    throw new Error('UPRN is required for council "city-of-bristol"');
  }

  const form = await fetchImpl(FINDER_URL, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!form.ok) {
    throw new Error(`Bristol bin day finder failed with HTTP ${form.status}`);
  }
  const csrf = (await form.text()).match(/name="_csrf" value="([^"]+)"/)?.[1];
  if (!csrf) throw new Error("Bristol bin day finder has changed: no form token");

  // The form sends the UPRN padded to 12 digits, and works without a postcode.
  const res = await fetchImpl(`${FINDER_URL}/your-collections`, {
    method: "POST",
    headers: {
      Cookie: form.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; "),
    },
    body: new URLSearchParams({
      _csrf: csrf,
      postcode: "",
      gazId: `UPRN${cleanUprn.padStart(12, "0")}`,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Bristol bin dates failed with HTTP ${res.status}`);
  }

  // The day after a collection the page may still show it as the next one.
  const bins = parseBristolBins(await res.text(), fromDate);
  const merged = mergeSameDayCollections(
    bins.filter((c) => c.collectionDate >= fromDate),
    "api"
  );
  if (merged.length === 0) {
    throw new Error("Bristol returned no upcoming collection dates");
  }
  return merged;
}
