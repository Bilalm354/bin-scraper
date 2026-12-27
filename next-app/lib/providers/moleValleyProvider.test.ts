import type { FeedGet } from "../councils/moleValleyFeed";
import {
  fetchMoleValleyCollections,
  parseMoleValleyBins,
} from "./moleValleyProvider";

const bins = (refuse: string, recycling: string) => `
<div class="panel"><strong>Selected address:</strong><p>1 High Street</p></div>
<div class="panel">
  <h2>Bins and Recycling</h2>
  <p>Please ensure your bins are out for collection by 6.00am.</p>
<!--<a href="https://example.com">Collection Day Calendar</a>-->
<strong>Refuse (black bin)</strong>
<p>Next collection - <strong>(Wed) ${refuse}</strong></p>

<strong>Recycling (green bin)</strong>
<p>Next collection - <strong>(Wed) ${recycling}</strong></p>

<strong>Food Waste</strong>
<p>Next collection - <strong>(Wed) ${recycling}</strong></p>

<p>We also collect Small Electricals and Textiles on each collection day - <a href="#"><strong>Read more</strong></a></p>
<h4>Additional Services</h4>
</div>
<div class="panel"><h2>Planning Applications</h2><p><strong>Decided</strong></p><p>01/02/2020</p></div>`;

const feature = (uprn: string, html: string) => ({
  properties: {
    blpu_uprn: uprn,
    address_string: `${uprn} High Street, Dorking, RH4 1AA`,
    three_column_layout_html: html,
  },
});

const page = (features: unknown[], next: string | null = null) => ({
  status: 200,
  body: JSON.stringify({ next, results: { features } }),
});

describe("moleValleyProvider", () => {
  it("reads only the dated bins from the bins panel", () => {
    expect(parseMoleValleyBins(bins("06/01/2027", "30/12/2026"))).toEqual([
      { collectionDate: "2027-01-06", binType: "Refuse (black bin)" },
      { collectionDate: "2026-12-30", binType: "Recycling (green bin)" },
      { collectionDate: "2026-12-30", binType: "Food Waste" },
    ]);
    expect(parseMoleValleyBins("<h2>Flooding</h2>")).toEqual([]);
  });

  it("finds a home on a later page and groups its bins by day", async () => {
    const get = jest
      .fn<ReturnType<FeedGet>, Parameters<FeedGet>>()
      .mockResolvedValueOnce(
        page([feature("100000000001", bins("01/01/2027", "01/01/2027"))], "p2")
      )
      .mockResolvedValueOnce(
        page([feature("100000000002", bins("06/01/2027", "30/12/2026"))])
      );

    await expect(
      fetchMoleValleyCollections(
        { postcode: "rh41aa", uprn: "100000000002", fromDate: "2026-12-27" },
        get
      )
    ).resolves.toEqual([
      {
        collectionDate: "2026-12-30",
        binTypes: ["Food Waste", "Recycling (green bin)"],
        source: "api",
      },
      {
        collectionDate: "2027-01-06",
        binTypes: ["Refuse (black bin)"],
        source: "api",
      },
    ]);
    expect(get.mock.calls[0][0]).toContain(
      "/RH4%201AA?format=json&page_size=100&page=1"
    );
    expect(get.mock.calls[1][0]).toContain("&page=2");
  });

  it("never uses a neighbour's dates", async () => {
    const get: FeedGet = async () =>
      page([feature("100000000001", bins("06/01/2027", "30/12/2026"))]);

    await expect(
      fetchMoleValleyCollections({ postcode: "RH4 1AA", uprn: "999999" }, get)
    ).rejects.toThrow("not found");
    await expect(
      fetchMoleValleyCollections({ postcode: "RH4 1AA", uprn: null }, get)
    ).rejects.toThrow("UPRN is required");
  });

  it("fails loudly on errors and past-only dates", async () => {
    const input = {
      postcode: "RH4 1AA",
      uprn: "100000000001",
      fromDate: "2027-02-01",
    };
    await expect(
      fetchMoleValleyCollections(input, async () => ({ status: 503, body: "" }))
    ).rejects.toThrow("HTTP 503");
    await expect(
      fetchMoleValleyCollections(input, async () =>
        page([feature("100000000001", bins("06/01/2027", "30/12/2026"))])
      )
    ).rejects.toThrow("no upcoming collection dates");
  });
});
