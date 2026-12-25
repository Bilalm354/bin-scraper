import type { CouncilPage } from "./councilPages";
import { findCouncilBySlug } from "./resolveCouncil";

/** The council blocks lookups, so its dates come from a calendar we set up. */
export function needsCalendarSetup(page: CouncilPage): boolean {
  return findCouncilBySlug(page.slug)?.providerMode === "recurrence";
}
