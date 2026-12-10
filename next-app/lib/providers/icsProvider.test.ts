import { fetchIcsCollections, parseIcsCollections } from "./icsProvider";

const SAMPLE_ICS = `BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
DTSTART;VALUE=DATE:20261201
SUMMARY:Old Collection
END:VEVENT
BEGIN:VEVENT
DTSTART;TZID=Europe/London:20261215T070000
SUMMARY:Green Recycling\\, Glass &
  Paper Bin
END:VEVENT
BEGIN:VEVENT
DTSTART;VALUE=DATE:20261215
SUMMARY:Food Waste Caddy
END:VEVENT
BEGIN:VEVENT
DTSTART:20261222T070000Z
SUMMARY:Black Refuse Bin
END:VEVENT
END:VCALENDAR`;

describe("icsProvider", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("unfolds lines, unescapes summaries, and merges same-day events from ICS", () => {
    const result = parseIcsCollections(SAMPLE_ICS, "2026-12-10");
    expect(result).toEqual([
      {
        collectionDate: "2026-12-15",
        binTypes: ["Food Waste Caddy", "Green Recycling, Glass & Paper Bin"],
        source: "ics",
      },
      {
        collectionDate: "2026-12-22",
        binTypes: ["Black Refuse Bin"],
        source: "ics",
      },
    ]);
  });

  it("fetches and parses remote ICS feed", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => SAMPLE_ICS,
    }) as unknown as typeof fetch;

    const result = await fetchIcsCollections({
      icsUrl: "https://example.gov.uk/bins.ics",
      fromDate: "2026-12-20",
    });
    expect(result).toEqual([
      {
        collectionDate: "2026-12-22",
        binTypes: ["Black Refuse Bin"],
        source: "ics",
      },
    ]);
  });
});
