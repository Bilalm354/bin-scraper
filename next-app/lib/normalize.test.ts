import {
  buildAddressKey,
  extractPostcodeOutcode,
  maskPhoneForDisplay,
  normalizePropertyIdentifier,
  normalizeUkPhone,
  normalizeUkPostcode,
  stripInvisibleChars,
  tryNormalizeUkPhone,
  tryNormalizeUkPostcode,
} from "./normalize";

describe("stripInvisibleChars", () => {
  it("strips directional formatting marks like U+202C and trims whitespace", () => {
    expect(stripInvisibleChars("  447478304740\u202C \u200B ")).toBe(
      "447478304740"
    );
    expect(stripInvisibleChars("\uFEFF12\u00A0High\u200E Street")).toBe(
      "12 High Street"
    );
  });
});

describe("normalizeUkPhone", () => {
  it("normalizes 07, +447, 00447, 447, and +44 (0)7 formats to 447xxxxxxxxx", () => {
    expect(normalizeUkPhone("07478304740")).toBe("447478304740");
    expect(normalizeUkPhone("+44 7478 304 740")).toBe("447478304740");
    expect(normalizeUkPhone("00447478304740")).toBe("447478304740");
    expect(normalizeUkPhone("447478304740")).toBe("447478304740");
    expect(normalizeUkPhone("+44 (0)7478-304-740")).toBe("447478304740");
  });

  it("handles trailing invisible Unicode characters (e.g. U+202C from Contacts)", () => {
    expect(normalizeUkPhone("447123456006\u202C")).toBe("447123456006");
  });

  it("rejects non-UK or invalid numbers", () => {
    expect(tryNormalizeUkPhone("01205123456")).toBeNull();
    expect(tryNormalizeUkPhone("12345")).toBeNull();
    expect(tryNormalizeUkPhone("")).toBeNull();
    expect(() => normalizeUkPhone("not-a-phone")).toThrow(
      "Invalid UK mobile number"
    );
  });
});

describe("maskPhoneForDisplay", () => {
  it("masks all but last 4 digits", () => {
    expect(maskPhoneForDisplay("447478304740")).toBe("••••4740");
    expect(maskPhoneForDisplay("07478304740\u202C")).toBe("••••4740");
    expect(maskPhoneForDisplay("12")).toBe("••••");
  });
});

describe("normalizeUkPostcode & extractPostcodeOutcode", () => {
  it("normalizes lowercase/unspaced postcodes into canonical single-space uppercase", () => {
    expect(normalizeUkPostcode("pe218rg")).toBe("PE21 8RG");
    expect(normalizeUkPostcode("  sw1a  1aa\u202C")).toBe("SW1A 1AA");
    expect(normalizeUkPostcode("OX10 8AA")).toBe("OX10 8AA");
  });

  it("rejects invalid postcodes", () => {
    expect(tryNormalizeUkPostcode("INVALID")).toBeNull();
    expect(tryNormalizeUkPostcode("12345")).toBeNull();
    expect(() => normalizeUkPostcode("BAD")).toThrow("Invalid UK postcode");
  });

  it("extracts outward postcode only", () => {
    expect(extractPostcodeOutcode("pe218rg")).toBe("PE21");
    expect(extractPostcodeOutcode("NW1 8QP")).toBe("NW1");
  });
});

describe("normalizePropertyIdentifier & buildAddressKey", () => {
  it("preserves numeric, alphanumeric, flat, and named properties", () => {
    expect(normalizePropertyIdentifier(" 12A ")).toBe("12A");
    expect(normalizePropertyIdentifier("Flat 3,   14\u200B")).toBe(
      "Flat 3, 14"
    );
    expect(normalizePropertyIdentifier("Rose Cottage")).toBe("Rose Cottage");
  });

  it("builds deterministic address keys preferring UPRN when available", () => {
    expect(
      buildAddressKey({
        councilSlug: "boston",
        postcode: "pe21 8rg",
        houseNumber: "Flat 3",
      })
    ).toBe("boston:pe218rg:flat-3");

    expect(
      buildAddressKey({
        councilSlug: "camden",
        uprn: "100021000123",
        postcode: "NW1 8QP",
        houseNumber: "1",
      })
    ).toBe("camden:uprn:100021000123");
  });
});
