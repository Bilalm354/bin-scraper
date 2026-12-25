import { COUNCIL_PAGES, getCouncilPage } from "./councilPages";
import { needsCalendarSetup } from "./needsCalendarSetup";
import { findCouncilBySlug } from "./resolveCouncil";

describe("council pages", () => {
  it("uses unique slugs that exist in the council registry", () => {
    const slugs = COUNCIL_PAGES.map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(findCouncilBySlug(slug)).not.toBeNull();
  });

  it("finds a page by slug, and nothing for other councils", () => {
    expect(getCouncilPage("boston")?.place).toBe("Boston");
    expect(getCouncilPage("aberdeen-city")).toBeNull();
    expect(getCouncilPage(null)).toBeNull();
  });

  it("knows which councils need a calendar set up", () => {
    expect(needsCalendarSetup(getCouncilPage("boston")!)).toBe(true);
    expect(needsCalendarSetup(getCouncilPage("camden")!)).toBe(false);
  });
});
