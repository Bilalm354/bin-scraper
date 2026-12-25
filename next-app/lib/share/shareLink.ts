import { getCouncilPage } from "../councils/councilPages";

const SITE = "https://www.binday.org";

/**
 * Link and message for telling a neighbour. It points at a public page only:
 * never the sharer's own /r/ link, which controls their reminders.
 */
export function buildShare(councilSlug?: string | null): {
  url: string;
  text: string;
} {
  const page = getCouncilPage(councilSlug);
  return {
    url: `${SITE}${page ? `/bins/${page.slug}` : "/"}?ref=share`,
    text: `Bin Day texts you the night before your bins go out${page ? ` in ${page.place}` : ""}. It's free, with no app needed:`,
  };
}
