import { getUkWeekday } from "../date/ukDate";
import { COUNCIL_FACTS, getCurrentHolidays } from "./councilFacts";
import { COUNCIL_PAGES } from "./councilPages";

const holidays = Object.entries(COUNCIL_FACTS).flatMap(([slug, facts]) =>
  facts.holidays ? [{ slug, ...facts.holidays }] : []
);

describe("council facts", () => {
  it("covers every council page and nothing else", () => {
    expect(Object.keys(COUNCIL_FACTS).sort()).toEqual(
      COUNCIL_PAGES.map((c) => c.slug).sort()
    );
  });

  it("links every fact to a secure page", () => {
    for (const facts of Object.values(COUNCIL_FACTS)) {
      const urls = [
        facts.checkUrl,
        facts.frequencies?.source,
        facts.holidays?.source,
      ].filter((url) => url !== undefined);
      for (const url of urls) expect(url).toMatch(/^https:\/\//);
    }
  });

  it.each(holidays)("has believable holiday dates for $slug", (h) => {
    for (const { changes } of h.tables) {
      for (const c of changes) {
        // Usual days are Monday to Friday, and every change is a short move.
        expect([1, 2, 3, 4, 5]).toContain(getUkWeekday(c.usual));
        expect(c.revised).not.toBe(c.usual);
        const days =
          Math.abs(Date.parse(c.revised) - Date.parse(c.usual)) / 86_400_000;
        expect(days).toBeLessThanOrEqual(4);
        expect(["2026-12-25", "2027-01-01"]).not.toContain(c.revised);
        if (c.revisedTo) expect(c.revisedTo > c.revised).toBe(true);
        expect((c.revisedTo ?? c.revised) <= h.showUntil).toBe(true);
      }
      const usual = changes.map((c) => c.usual);
      expect(usual).toEqual([...new Set(usual)].sort());
    }
  });
});

describe("getCurrentHolidays", () => {
  const rows = (slug: string, today: string) =>
    getCurrentHolidays(slug, today)?.tables.flatMap((t) => t.changes) ?? [];

  it("drops changes once both dates have passed", () => {
    expect(rows("west-suffolk", "2026-12-25")).toHaveLength(16);
    expect(rows("west-suffolk", "2026-12-29")[0].usual).toBe("2026-12-25");
    expect(rows("west-suffolk", "2026-12-30")[0].usual).toBe("2026-12-28");
  });

  it("keeps an early collection until the usual day has passed", () => {
    expect(rows("leicester", "2026-12-25")[0].usual).toBe("2026-12-25");
  });

  it("keeps a date range until its last day", () => {
    expect(rows("boston", "2027-01-02")).toHaveLength(1);
  });

  it("shows nothing once the period is over", () => {
    expect(getCurrentHolidays("west-suffolk", "2027-01-17")).not.toBeNull();
    expect(getCurrentHolidays("west-suffolk", "2027-01-18")).toBeNull();
    expect(getCurrentHolidays("aberdeen-city", "2026-12-25")).toBeNull();
  });
});
