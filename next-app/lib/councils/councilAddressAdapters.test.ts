import {
  BLOCKED_ADDRESS_ADAPTER_SLUGS,
  FREE_ADDRESS_ADAPTER_SLUGS,
  hasFreeCouncilAddressAdapter,
  isBlockedCouncilAddressAdapter,
  lookupCouncilAddresses,
} from "./councilAddressAdapters";
import { fetchMoleValleyProperties } from "./moleValleyFeed";

jest.mock("./moleValleyFeed", () => ({
  fetchMoleValleyProperties: jest.fn(),
}));

describe("councilAddressAdapters", () => {
  it("recognizes all 8 supported free council slugs", () => {
    expect(FREE_ADDRESS_ADAPTER_SLUGS).toHaveLength(8);
    for (const slug of FREE_ADDRESS_ADAPTER_SLUGS) {
      expect(hasFreeCouncilAddressAdapter(slug)).toBe(true);
      expect(isBlockedCouncilAddressAdapter(slug)).toBe(false);
    }
    expect(hasFreeCouncilAddressAdapter("boston")).toBe(false);
    expect(hasFreeCouncilAddressAdapter(null)).toBe(false);
    expect(isBlockedCouncilAddressAdapter("boston")).toBe(false);
    expect(isBlockedCouncilAddressAdapter(null)).toBe(false);
  });

  it("marks rochdale and west-suffolk as blocked and skips fetching", async () => {
    expect(BLOCKED_ADDRESS_ADAPTER_SLUGS).toEqual(["rochdale", "west-suffolk"]);
    const mockFetch = jest.fn();
    for (const slug of BLOCKED_ADDRESS_ADAPTER_SLUGS) {
      expect(hasFreeCouncilAddressAdapter(slug)).toBe(false);
      expect(isBlockedCouncilAddressAdapter(slug)).toBe(true);
      const res = await lookupCouncilAddresses(
        slug,
        slug === "west-suffolk" ? "IP33 3YU" : "OL16 1XU",
        mockFetch as unknown as typeof fetch
      );
      expect(res).toEqual([]);
    }
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("returns [] cleanly without fetching for unsupported councils", async () => {
    const mockFetch = jest.fn();
    const res = await lookupCouncilAddresses(
      "boston",
      "NW1 6XE",
      mockFetch as unknown as typeof fetch
    );
    expect(res).toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  describe("braintree", () => {
    const question = "qe15dda0155d237d1ea161004d1839e3369ed4831";
    const formPage = {
      ok: true,
      status: 200,
      headers: { getSetCookie: () => ["PHPSESSID=abc; path=/; HttpOnly"] },
      text: async () => '<input type="hidden" name="__token" value="tok&amp;1">',
    };

    it("sends the postcode with the form's token and cookie, and reads the address list", async () => {
      const mockFetch = jest
        .fn()
        .mockResolvedValueOnce(formPage)
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          text: async () => `
            <select name="other"><option value="100000000009">9 Wrong List</option></select>
            <select id="a" name="${question}_1_0">
              <option value="0">Select an address...</option>
              <option value="100000000002">10 Example Road, Braintree, CM7 1AA</option>
              <option value="100000000001" selected>2 Example Road, Braintree, CM7 1AA</option>
              <option value="100000000003">St Mary&#039;s House, Example Road, Braintree, CM7 1AA</option>
            </select>`,
        });

      const res = await lookupCouncilAddresses(
        "braintree",
        "cm71aa",
        mockFetch as unknown as typeof fetch
      );

      const [, request] = mockFetch.mock.calls[1];
      expect(request.headers.Cookie).toBe("PHPSESSID=abc");
      expect(Object.fromEntries(request.body)).toEqual({
        __token: "tok&1",
        page: "5730",
        locale: "en_GB",
        [`${question}_0_0`]: "CM7 1AA",
        next: "Next",
      });
      expect(res.map((r) => r.uprn)).toEqual([
        "100000000001",
        "100000000002",
        "100000000003",
      ]);
      expect(res[0]).toMatchObject({
        houseNumber: "2",
        street: "Example Road",
        city: "Braintree",
        postcode: "CM7 1AA",
      });
      expect(res[2].houseNumber).toBe("St Mary's House");
    });

    it("returns [] when the council knows no address there", async () => {
      const mockFetch = jest
        .fn()
        .mockResolvedValueOnce(formPage)
        .mockResolvedValueOnce({ ok: true, status: 200, text: async () => "" });
      await expect(
        lookupCouncilAddresses(
          "braintree",
          "CM7 1AA",
          mockFetch as unknown as typeof fetch
        )
      ).resolves.toEqual([]);
    });

    it("throws when the form has no token", async () => {
      const mockFetch = jest
        .fn()
        .mockResolvedValue({ ...formPage, text: async () => "<html></html>" });
      await expect(
        lookupCouncilAddresses(
          "braintree",
          "CM7 1AA",
          mockFetch as unknown as typeof fetch
        )
      ).rejects.toThrow("no form token");
    });
  });

  it("city-of-bristol preserves leading zeros on UPRN, sorts naturally, and dedupes", async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        data: [
          {
            GAZ_ID: "UPRN000000337941",
            addressFull: "10 Lilton Walk  Bristol  BS13 7AH",
          },
          {
            GAZ_ID: "UPRN000000337940",
            addressFull: "First Floor Flat  2 Lilton Walk  Bristol  BS13 7AH",
          },
          {
            GAZ_ID: "UPRN000000337940",
            addressFull: "First Floor Flat  2 Lilton Walk  Bristol  BS13 7AH",
          },
          {
            GAZ_ID: "UPRN000000000001",
            UPRN: "000000000001",
            propertyNumber: "City Hall",
            postcode: "BS1 5TR",
            addressFull: "City Hall College Green Bristol BS1 5TR",
          },
        ],
      }),
    });

    const res = await lookupCouncilAddresses(
      "city-of-bristol",
      "bs137ah",
      mockFetch as unknown as typeof fetch
    );

    expect(res).toHaveLength(3);
    expect(res[0]).toEqual({
      uprn: "000000337941",
      address: "10 Lilton Walk Bristol BS13 7AH",
      houseNumber: "10",
      street: "Lilton Walk",
      city: "Bristol",
      postcode: "BS13 7AH",
    });
    expect(res[1]).toMatchObject({
      uprn: "000000000001",
      houseNumber: "City Hall",
      street: "College Green",
      city: "Bristol",
      postcode: "BS1 5TR",
    });
    expect(res[2]).toEqual({
      uprn: "000000337940",
      address: "First Floor Flat 2 Lilton Walk Bristol BS13 7AH",
      houseNumber: "First Floor Flat, 2",
      street: "Lilton Walk",
      city: "Bristol",
      postcode: "BS13 7AH",
    });
  });

  it("north-lincolnshire parses Results JSON", async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        count: 1,
        msg: "OK",
        Results: [
          {
            display: "Church Square House, 30-40 High Street, Scunthorpe, DN15 6NL",
            flat: "",
            house: "30-40 CHURCH SQUARE HOUSE",
            street: "HIGH STREET",
            town: "SCUNTHORPE",
            postcode: "DN15 6NL",
            uprn: "100051965899",
          },
        ],
      }),
    });

    const res = await lookupCouncilAddresses(
      "north-lincolnshire",
      "DN156NL",
      mockFetch as unknown as typeof fetch
    );

    expect(res).toEqual([
      {
        uprn: "100051965899",
        address: "Church Square House, 30-40 High Street, Scunthorpe, DN15 6NL",
        houseNumber: "30-40 CHURCH SQUARE HOUSE",
        street: "HIGH STREET",
        city: "SCUNTHORPE",
        postcode: "DN15 6NL",
      },
    ]);
  });

  it("north-northamptonshire sends browser User-Agent and extracts houseNumber", async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        data: [
          {
            UPRN: "100031076909",
            Address: "FAIRWAY  THE CLOSE, KETTERING, NN15 6AG",
            Street: "THE CLOSE",
            Town: "KETTERING",
            Postcode: null,
          },
          {
            UPRN: "100031076898",
            Address: "1 THE CLOSE, KETTERING, NN15 6AG",
            Street: "THE CLOSE",
            Town: "KETTERING",
            Postcode: null,
          },
        ],
      }),
    });

    const res = await lookupCouncilAddresses(
      "north-northamptonshire",
      "NN15 6AG",
      mockFetch as unknown as typeof fetch
    );

    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("premiselist/NN15%206AG");
    expect((init.headers as Record<string, string>)["User-Agent"]).toContain(
      "Mozilla/5.0"
    );

    expect(res).toEqual([
      {
        uprn: "100031076898",
        address: "1 THE CLOSE, KETTERING, NN15 6AG",
        houseNumber: "1",
        street: "THE CLOSE",
        city: "KETTERING",
        postcode: "NN15 6AG",
      },
      {
        uprn: "100031076909",
        address: "FAIRWAY THE CLOSE, KETTERING, NN15 6AG",
        houseNumber: "FAIRWAY",
        street: "THE CLOSE",
        city: "KETTERING",
        postcode: "NN15 6AG",
      },
    ]);
  });

  it("pembrokeshire parses suggestions array", async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        suggestions: [
          {
            value:
              "H BLOCK, TASKER MILWARD VC SCHOOL, PORTFIELD AVENUE, HAVERFORDWEST, PEMBROKESHIRE, SA61 1EQ",
            data: "10090689356",
          },
          {
            value: "12 HIGH STREET, HAVERFORDWEST, PEMBROKESHIRE, SA61 1EQ",
            data: "10090689999",
          },
        ],
      }),
    });

    const res = await lookupCouncilAddresses(
      "pembrokeshire",
      "SA61 1EQ",
      mockFetch as unknown as typeof fetch
    );

    expect(res).toEqual([
      {
        uprn: "10090689999",
        address: "12 HIGH STREET, HAVERFORDWEST, PEMBROKESHIRE, SA61 1EQ",
        houseNumber: "12",
        street: "HIGH STREET",
        city: "HAVERFORDWEST",
        postcode: "SA61 1EQ",
      },
      {
        uprn: "10090689356",
        address:
          "H BLOCK, TASKER MILWARD VC SCHOOL, PORTFIELD AVENUE, HAVERFORDWEST, PEMBROKESHIRE, SA61 1EQ",
        houseNumber: "H BLOCK, TASKER MILWARD VC SCHOOL",
        street: "PORTFIELD AVENUE",
        city: "HAVERFORDWEST",
        postcode: "SA61 1EQ",
      },
    ]);
  });

  it("south-oxfordshire parses HTML anchor UPRNs and decodes entities", async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => `
        <ul>
          <li><a href="LocalSearch.jsp?UPRN=100120858873">12 Oxford Crescent, Didcot, OX11 7AY</a></li>
          <li><a href="LocalSearch.jsp?UPRN=100120858871">2 &amp; 2a Oxford Crescent, Didcot, OX11 7AY</a></li>
        </ul>
      `,
    });

    const res = await lookupCouncilAddresses(
      "south-oxfordshire",
      "OX11 7AY",
      mockFetch as unknown as typeof fetch
    );

    expect(res).toEqual([
      {
        uprn: "100120858871",
        address: "2 & 2a Oxford Crescent, Didcot, OX11 7AY",
        houseNumber: "2 & 2a",
        street: "Oxford Crescent",
        city: "Didcot",
        postcode: "OX11 7AY",
      },
      {
        uprn: "100120858873",
        address: "12 Oxford Crescent, Didcot, OX11 7AY",
        houseNumber: "12",
        street: "Oxford Crescent",
        city: "Didcot",
        postcode: "OX11 7AY",
      },
    ]);
  });

  it("leicester posts to biffaleicester admin-ajax, skips * PARENT BLOCK, and preserves 12-digit UPRN", async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        anyType: [
          {
            UPRNID: "002465218862",
            UPRNAddress: "* PARENT BLOCK, 1-39 KASHMIR ROAD, LEICESTER, LE1 2NA",
          },
          {
            UPRNID: "002465080597",
            UPRNAddress: "Flat 2, 12 HIGH STREET, LEICESTER, LE1 2NA",
          },
          {
            UPRNID: "002465080586",
            UPRNAddress: "1 KASHMIR ROAD, LEICESTER, LE1 2NA",
          },
        ],
      }),
    });

    const res = await lookupCouncilAddresses(
      "leicester",
      "le12na",
      mockFetch as unknown as typeof fetch
    );

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://biffaleicester.co.uk/wp-admin/admin-ajax.php");
    expect(init.method).toBe("POST");
    expect(init.body).toBe("action=get_uprn_api&postcode=LE1+2NA");

    expect(res).toEqual([
      {
        uprn: "002465080586",
        address: "1 KASHMIR ROAD, LEICESTER, LE1 2NA",
        houseNumber: "1",
        street: "KASHMIR ROAD",
        city: "Leicester",
        postcode: "LE1 2NA",
      },
      {
        uprn: "002465080597",
        address: "Flat 2, 12 HIGH STREET, LEICESTER, LE1 2NA",
        houseNumber: "Flat 2, 12",
        street: "HIGH STREET",
        city: "Leicester",
        postcode: "LE1 2NA",
      },
    ]);
  });

  it("mole-valley lists houses and flats, but not businesses without collections", async () => {
    jest.mocked(fetchMoleValleyProperties).mockResolvedValueOnce([
      {
        uprn: "100000000002",
        address: "Flat 5, Lawster House, 140 South Street, Dorking, RH4 1AA",
        html: "<p>Next collection - </p>",
      },
      {
        uprn: "100000000001",
        address: "9 South Street, Dorking, RH4 1AA",
        html: "<p>Next collection - </p>",
      },
      {
        uprn: "100000000003",
        address: "Some Shop, 11 South Street, Dorking, RH4 1AA",
        html: "<h2>Bins and Recycling</h2>",
      },
    ]);

    const res = await lookupCouncilAddresses("mole-valley", "rh41aa");

    expect(fetchMoleValleyProperties).toHaveBeenCalledWith("RH4 1AA");
    expect(res).toEqual([
      {
        uprn: "100000000001",
        address: "9 South Street, Dorking, RH4 1AA",
        houseNumber: "9",
        street: "South Street",
        city: "Dorking",
        postcode: "RH4 1AA",
      },
      {
        uprn: "100000000002",
        address: "Flat 5, Lawster House, 140 South Street, Dorking, RH4 1AA",
        houseNumber: "Flat 5, Lawster House, 140",
        street: "South Street",
        city: "Dorking",
        postcode: "RH4 1AA",
      },
    ]);
  });

  it("leicester returns [] when anyType is missing and throws on HTTP error", async () => {
    const emptyFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({}),
    });
    await expect(
      lookupCouncilAddresses(
        "leicester",
        "LE1 2NA",
        emptyFetch as unknown as typeof fetch
      )
    ).resolves.toEqual([]);

    const errorFetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 503,
    });
    await expect(
      lookupCouncilAddresses(
        "leicester",
        "LE1 2NA",
        errorFetch as unknown as typeof fetch
      )
    ).rejects.toThrow("Leicester lookup failed with HTTP 503");
  });
});
