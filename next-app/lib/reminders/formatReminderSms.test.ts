import { formatReminderSms } from "./formatReminderSms";

describe("formatReminderSms", () => {
  it("formats a clean single-segment GSM-7 SMS with short report link", () => {
    const res = formatReminderSms({
      dateStr: "2026-12-14",
      binTypes: ["Blue Recycling Bin", "Food Caddy"],
      reportToken: "x7k2m9ab",
      appBaseUrl: "https://binday.org",
    });

    expect(res.encoding).toBe("GSM-7");
    expect(res.segments).toBe(1);
    expect(res.length).toBeLessThanOrEqual(160);
    expect(res.message).toBe(
      "Bin Day: Tomorrow (Mon 14 Dec) - Blue Recycling Bin & Food Caddy\nStop or report: binday.org/r/x7k2m9ab"
    );
  });

  it("keeps a verbose 6-bin list intact within 2 GSM-7 segments", () => {
    const res = formatReminderSms({
      dateStr: "2026-12-15",
      binTypes: [
        "3 x Black/Grey Bags (Residual Waste)",
        "Blue Bag (Card and Cardboard)",
        "Blue Box (Paper)",
        "Green Box (Glass)",
        "Green Food Waste Caddy",
        "Red Bag (Metal Packaging, Plastic packaging and cartons)",
      ],
      reportToken: "tok1234567",
    });

    expect(res.encoding).toBe("GSM-7");
    expect(res.segments).toBe(2);
    expect(res.length).toBeLessThanOrEqual(306);
    expect(res.message).toContain("Red Bag (Metal Packaging, Plastic packaging and cartons)");
    expect(res.message).not.toContain("more");
    expect(res.message).toContain("binday.org/r/tok1234567");
  });

  it("strips non-GSM-7 emojis/smart punctuation and caps ultra-long lists at 2 segments", () => {
    const res = formatReminderSms({
      dateStr: "2026-12-15",
      binTypes: [
        "Purple/Purple-lidded Paper & Cardboard Bin 🗑️ — Extra Long Description Round A",
        "Green Garden Waste Subscription Bin – Seasonal Collection Zone North",
        "Black Residual Refuse Wheelie Bin With Extended Side Waste Guidance",
        "Food Waste Kerbside Caddy Including Compostable Liners",
        "Glass & Mixed Cans Box For Roadside Recycling Collection",
        "Small Electrical Items & Household Batteries Collection Bag",
      ],
      reportToken: "tok1234567",
    });

    expect(res.encoding).toBe("GSM-7");
    expect(res.segments).toBeLessThanOrEqual(2);
    expect(res.length).toBeLessThanOrEqual(306);
    expect(res.message).toContain("Bin Day: Tomorrow (Tue 15 Dec) - ");
    expect(res.message).toContain("binday.org/r/tok1234567");
  });

  const base = { dateStr: "2026-12-30", reportToken: "abcdefghijk" };

  it("links to the council in one segment", () => {
    const res = formatReminderSms({
      ...base,
      binTypes: ["Food collection", "Recycling collection", "Rubbish collection"],
      councilSlug: "camden",
    });
    expect(res.message).toContain(
      "\nCheck: binday.org/c/camden\nStop or report: binday.org/r/abcdefghijk"
    );
    expect(res.segments).toBe(1);
  });

  it("leaves the council link out when we do not have one", () => {
    const res = formatReminderSms({
      ...base,
      binTypes: ["Refuse"],
      councilSlug: "pending",
    });
    expect(res.message).not.toContain("Check:");
  });

  it("says there is no collection tomorrow and gives the real date", () => {
    const res = formatReminderSms({
      ...base,
      binTypes: [],
      moved: { collectionDate: "2027-01-02", binTypes: ["Blue Bins", "Food Bins"] },
      councilSlug: "west-suffolk",
    });
    expect(res.message).toBe(
      "Bin Day: No collection tomorrow (Wed 30 Dec). Next is Sat 2 Jan - Blue Bins & Food Bins. We'll text you the night before.\nCheck: binday.org/c/west-suffolk\nStop or report: binday.org/r/abcdefghijk"
    );
    expect(res.segments).toBe(2);
  });

  it("flags a collection that is not on the usual day", () => {
    const res = formatReminderSms({
      ...base,
      dateStr: "2026-12-31",
      binTypes: ["Recycling", "Refuse"],
      usualWeekday: 5,
    });
    expect(res.message).toContain(
      "Bin Day: Tomorrow (Thu 31 Dec, not the usual Fri) - Recycling & Refuse\n"
    );
  });

  it("names the bins that moved when others are still collected", () => {
    const res = formatReminderSms({
      ...base,
      dateStr: "2026-12-28",
      binTypes: ["Food Waste Caddy"],
      moved: {
        collectionDate: "2026-12-29",
        binTypes: ["Purple-lidded Paper/Card Bin"],
      },
      councilSlug: "boston",
    });
    expect(res.message).toContain(
      "Tomorrow (Mon 28 Dec) - Food Waste Caddy. Not Purple-lidded Paper/Card Bin: next on Tue 29 Dec\n"
    );
    expect(res.segments).toBeLessThanOrEqual(2);
  });

  it("does not state an unconfirmed date as fact", () => {
    const res = formatReminderSms({
      ...base,
      dateStr: "2026-12-28",
      binTypes: ["Food Waste Caddy"],
      isUnsure: true,
      councilSlug: "boston",
    });
    expect(res.message).toBe(
      "Bin Day: Your collection tomorrow (Mon 28 Dec) may change for the bank holiday. Please check - Food Waste Caddy\nCheck: binday.org/c/boston\nStop or report: binday.org/r/abcdefghijk"
    );
    expect(res.segments).toBeLessThanOrEqual(2);
  });

  it("keeps the new date and links when the lists are far too long", () => {
    const long = Array.from({ length: 5 }, (_, i) => `Bin ${i} ${"x".repeat(150)}`);
    for (const binTypes of [long, []]) {
      const res = formatReminderSms({
        ...base,
        binTypes,
        moved: { collectionDate: "2027-01-02", binTypes: long },
        councilSlug: "north-northamptonshire",
      });
      expect(res.length).toBeLessThanOrEqual(306);
      expect(res.message).toContain("Sat 2 Jan");
      expect(res.message).toContain("binday.org/c/north-northamptonshire\n");
      expect(res.message).toContain("binday.org/r/abcdefghijk");
    }
  });
});
