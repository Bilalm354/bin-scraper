import { getBinBadgeStyle, getCollectionDayLabel } from "./binBadgeStyle";

describe("getBinBadgeStyle", () => {
  it("maps food waste and organic caddies to amber", () => {
    expect(getBinBadgeStyle("Food Waste Caddy").dotClass).toBe("bg-amber-500");
    expect(getBinBadgeStyle("Brown Organic Bin").dotClass).toBe("bg-amber-500");
  });

  it("maps green refuse before generic refuse so green stays emerald", () => {
    expect(getBinBadgeStyle("Green Refuse Bin").dotClass).toBe(
      "bg-emerald-500",
    );
    expect(getBinBadgeStyle("Garden Waste").dotClass).toBe("bg-emerald-500");
  });

  it("maps blue and recycling bins to blue", () => {
    expect(getBinBadgeStyle("Blue Recycling Bin").dotClass).toBe("bg-blue-500");
    expect(getBinBadgeStyle("Dry Recycling").dotClass).toBe("bg-blue-500");
  });

  it("maps paper, card, and purple-lidded bins to crisp silver-slate", () => {
    expect(getBinBadgeStyle("Purple-lidded Paper/Card Bin").dotClass).toBe(
      "bg-slate-200",
    );
    expect(getBinBadgeStyle("Paper & Card").dotClass).toBe("bg-slate-200");
  });

  it("falls back to neutral slate for black or unknown bins", () => {
    expect(getBinBadgeStyle("Black General Waste").dotClass).toBe(
      "bg-slate-400",
    );
    expect(getBinBadgeStyle("Residual Bin").dotClass).toBe("bg-slate-400");
  });
});

describe("getCollectionDayLabel", () => {
  it("labels today, tomorrow, and future dates cleanly", () => {
    expect(getCollectionDayLabel("2026-12-17", "2026-12-17")).toBe("Today");
    expect(getCollectionDayLabel("2026-12-18", "2026-12-17")).toBe("Tomorrow");
    expect(getCollectionDayLabel("2026-12-21", "2026-12-17")).toBe(
      "Next collection",
    );
  });
});
