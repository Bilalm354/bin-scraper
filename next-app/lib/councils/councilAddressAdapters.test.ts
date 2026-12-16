import {
  FREE_ADDRESS_ADAPTER_SLUGS,
  hasFreeCouncilAddressAdapter,
  lookupCouncilAddresses,
} from "./councilAddressAdapters";

describe("councilAddressAdapters", () => {
  it("recognizes all 8 supported free council slugs", () => {
    expect(FREE_ADDRESS_ADAPTER_SLUGS).toHaveLength(8);
    for (const slug of FREE_ADDRESS_ADAPTER_SLUGS) {
      expect(hasFreeCouncilAddressAdapter(slug)).toBe(true);
    }
    expect(hasFreeCouncilAddressAdapter("boston")).toBe(false);
    expect(hasFreeCouncilAddressAdapter(null)).toBe(false);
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

  it("west-suffolk performs 2-step AchieveService session auth + XML Row parse", async () => {
    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ "set-cookie": "PHPSESSID=abc123; path=/" }),
        json: async () => ({ "auth-session": "sid-ws-1" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          status: "done",
          data: `<Responses><RequestResponse><DatabaseResponse><Rows><Row id="0"><result column="display" IsNull="false">West Suffolk House Western Way, Bury St Edmunds</result><result column="house" IsNull="false">West Suffolk House</result><result column="flat" IsNull="false"></result><result column="street" IsNull="false">Western Way</result><result column="town" IsNull="false">Bury St Edmunds</result><result column="postcode" IsNull="false">IP33 3YU</result><result column="uprn" IsNull="false">10023128504</result></Row></Rows></DatabaseResponse></RequestResponse></Responses>`,
        }),
      });

    const res = await lookupCouncilAddresses(
      "west-suffolk",
      "IP33 3YU",
      mockFetch as unknown as typeof fetch
    );

    expect(mockFetch).toHaveBeenCalledTimes(2);
    const [runUrl, runInit] = mockFetch.mock.calls[1] as [string, RequestInit];
    expect(runUrl).toContain("id=5e74ddff597c3");
    expect(runUrl).toContain("sid=sid-ws-1");
    expect((runInit.headers as Record<string, string>).Cookie).toBe(
      "PHPSESSID=abc123"
    );

    expect(res).toEqual([
      {
        uprn: "10023128504",
        address: "West Suffolk House Western Way, Bury St Edmunds",
        houseNumber: "West Suffolk House",
        street: "Western Way",
        city: "Bury St Edmunds",
        postcode: "IP33 3YU",
      },
    ]);
  });

  it("rochdale performs 2-step AchieveService lookup with flat+house combination", async () => {
    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ "set-cookie": "AWSALB=xyz; Path=/" }),
        json: async () => ({ "auth-session": "sid-rc-1" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          status: "done",
          data: `<Rows><Row id="0"><result column="display">Flat 2, 14 Smith Street, Rochdale, OL16 1XU</result><result column="flat">Flat 2</result><result column="house">14</result><result column="street">Smith Street</result><result column="town">Rochdale</result><result column="postcode">OL16 1XU</result><result column="uprn">10096505453</result></Row></Rows>`,
        }),
      });

    const res = await lookupCouncilAddresses(
      "rochdale",
      "OL16 1XU",
      mockFetch as unknown as typeof fetch
    );

    expect(mockFetch.mock.calls[1][0]).toContain("id=689de2aea6584");
    expect(res).toEqual([
      {
        uprn: "10096505453",
        address: "Flat 2, 14 Smith Street, Rochdale, OL16 1XU",
        houseNumber: "Flat 2, 14",
        street: "Smith Street",
        city: "Rochdale",
        postcode: "OL16 1XU",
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
