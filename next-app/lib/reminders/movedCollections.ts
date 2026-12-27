import { getUkWeekday } from "../date/ukDate";
import { addDaysIso, diffDaysIso } from "../schedules/recurrenceEngine";

export interface DatedCollection {
  collectionDate: string;
  binTypes: string[];
}

export interface TomorrowPlan {
  /** Bins collected tomorrow. Empty when nothing is. */
  binTypes: string[];
  /** Tomorrow is a collection, but not on this weekday as it normally is. */
  usualWeekday?: number;
  /** Bins that people may expect tomorrow, and the day they are really due. */
  moved?: DatedCollection;
}

/** Longest delay seen so far: Bristol, Wednesday to the next Monday. */
const MAX_DELAY_DAYS = 5;
/** Days either side of tomorrow used to check what the usual weekday is. */
export const PATTERN_WINDOW_DAYS = 21;

/**
 * Works out what to text about tomorrow, or null when there is nothing to say.
 *
 * It only compares dates with the address's usual weekday, so it covers changes
 * from `holiday_overrides` and ones the council already put in its own dates.
 */
export function planForTomorrow({
  collections,
  tomorrow,
  expectedWeekday,
}: {
  /** This address's collections within PATTERN_WINDOW_DAYS of tomorrow. */
  collections: DatedCollection[];
  tomorrow: string;
  expectedWeekday: number | null;
}): TomorrowPlan | null {
  const binTypes =
    collections.find((c) => c.collectionDate === tomorrow)?.binTypes ?? [];
  const plain = binTypes.length > 0 ? { binTypes } : null;
  if (expectedWeekday === null) return plain;

  const countOn = (weekday: number) =>
    collections.filter((c) => getUkWeekday(c.collectionDate) === weekday).length;
  // The usual weekday comes from the first sync, which may have been in a
  // holiday week. Only call another day unusual if the dates agree.
  const isUnusual = (date: string) => {
    const weekday = getUkWeekday(date);
    return (
      weekday !== expectedWeekday &&
      countOn(expectedWeekday) > 0 &&
      countOn(expectedWeekday) >= countOn(weekday)
    );
  };

  if (getUkWeekday(tomorrow) !== expectedWeekday) {
    return plain && isUnusual(tomorrow)
      ? { binTypes, usualWeekday: expectedWeekday }
      : plain;
  }

  const next = collections
    .filter((c) => c.collectionDate > tomorrow && c.binTypes.length > 0)
    .sort((a, b) => a.collectionDate.localeCompare(b.collectionDate))[0];
  if (
    !next ||
    diffDaysIso(next.collectionDate, tomorrow) > MAX_DELAY_DAYS ||
    !isUnusual(next.collectionDate) ||
    // A bin on both days means `next` is the following round, moved early.
    next.binTypes.some((bin) => binTypes.includes(bin))
  ) {
    return plain;
  }
  return { binTypes, moved: next };
}

export function patternWindow(tomorrow: string): { from: string; to: string } {
  return {
    from: addDaysIso(tomorrow, -PATTERN_WINDOW_DAYS),
    to: addDaysIso(tomorrow, PATTERN_WINDOW_DAYS),
  };
}
