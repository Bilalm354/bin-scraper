import { COUNCIL_FACTS } from "./councilFacts";

/** The council's own page for checking a collection day, or null. */
export function getCouncilCheckUrl(slug: string): string | null {
  return Object.hasOwn(COUNCIL_FACTS, slug) ? COUNCIL_FACTS[slug].checkUrl : null;
}

/**
 * Short path used in texts. It redirects to the council, because the council's
 * own addresses are long enough to double the cost of most texts.
 */
export function getCouncilCheckPath(slug: string): string | null {
  return getCouncilCheckUrl(slug) ? `/c/${slug}` : null;
}
