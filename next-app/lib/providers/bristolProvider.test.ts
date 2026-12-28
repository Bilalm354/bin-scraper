import { findCouncilBySlug } from "../councils/resolveCouncil";
import {
  fetchBristolCollections,
  parseBristolBins,
  resolveYearlessDate,
} from "./bristolProvider";

const bin = (id: string, name: string, last: string, next: string) => `
<div id="${id}">
  <h2><span id="${id}ContainerName">${name}</span></h2>
  <p><strong>Last collection:</strong> <br/><span id="${id}LastCollectionDate">${last}</span></p>
  <p><strong>Next collection:</strong> <br/><span id="${id}NextCollectionDate">${next}</span></p>
</div>`;

const PAGE = `
<div id="christmasTree"><h2><span id="christmasTreeContainerName">Christmas tree</span></h2></div>
<div id="containers">
${bin("blackWheelieBin180Litres", "Black wheelie bin (180 litres)", "Wednesday 23 December", "Saturday 9 January")}
${bin("brownFoodWasteBin", "Brown food waste bin", "Wednesday 23 December", "Monday 4 January")}
${bin("redRecyclingBag", "Red recycling bag", "Wednesday 23 December", "Monday 4 January")}
</div>`;

const FORM = '<input type="hidden" name="_csrf" value="token-1" />';

function mockFetch(resultPage: string, status = 200) {
  const headers = new Headers();
  headers.append("Set-Cookie", "SESSION=abc; Path=/; HttpOnly");
  return jest
    .fn()
    .mockResolvedValueOnce(new Response(FORM, { headers }))
    .mockResolvedValueOnce(new Response(resultPage, { status }));
}

describe("bristolProvider", () => {
  it("is read directly, not through the Python library", () => {
    expect(findCouncilBySlug("city-of-bristol")?.providerMode).toBe("api");
  });

  it.each([
    ["Monday 4 January", "2026-12-27", "2027-01-04"],
    ["Monday 4 January", "2027-01-04", "2027-01-04"],
    ["Wednesday 23 December", "2026-12-27", "2026-12-23"],
    ["Thursday 31 December", "2027-01-01", "2026-12-31"],
    ["Tuesday 29 February", "2028-02-20", "2028-02-29"],
  ])("reads %s on %s as %s", (text, today, expected) => {
    expect(resolveYearlessDate(text, today)).toBe(expected);
  });

  it.each(["Tuesday 4 January", "Monday 30 February", "To be confirmed"])(
    "refuses to guess %s",
    (text) => {
      expect(() => resolveYearlessDate(text, "2026-12-27")).toThrow(
        "cannot read"
      );
    }
  );

  it.each(["", "Not available"])("skips the tree booking and a bin dated '%s'", (next) => {
    const paused = bin("garden", "Garden waste bin", "Monday 14 December", next);
    expect(
      parseBristolBins(PAGE + paused, "2026-12-27").map((b) => b.binType)
    ).toEqual([
      "Black wheelie bin (180 litres)",
      "Brown food waste bin",
      "Red recycling bag",
    ]);
  });

  it("sends the form token and cookie, and groups bins by day", async () => {
    const fetchImpl = mockFetch(PAGE);
    await expect(
      fetchBristolCollections({ uprn: "12345", fromDate: "2026-12-27" }, fetchImpl)
    ).resolves.toEqual([
      {
        collectionDate: "2027-01-04",
        binTypes: ["Brown food waste bin", "Red recycling bag"],
        source: "api",
      },
      {
        collectionDate: "2027-01-09",
        binTypes: ["Black wheelie bin (180 litres)"],
        source: "api",
      },
    ]);
    const [, init] = fetchImpl.mock.calls[1];
    expect(init.headers.Cookie).toBe("SESSION=abc");
    expect(init.body.get("_csrf")).toBe("token-1");
    expect(init.body.get("gazId")).toBe("UPRN000000012345");
  });

  it("fails clearly when the council shows no dates", async () => {
    const run = (page: string, status?: number) =>
      fetchBristolCollections(
        { uprn: "12345", fromDate: "2026-12-27" },
        mockFetch(page, status)
      );
    await expect(run("Sorry, we can't find that page")).rejects.toThrow(
      "no upcoming"
    );
    await expect(run("", 500)).rejects.toThrow("HTTP 500");
    await expect(fetchBristolCollections({ uprn: " " })).rejects.toThrow(
      "UPRN is required"
    );
  });
});
