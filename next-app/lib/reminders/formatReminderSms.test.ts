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
      "Bin Day: Tomorrow (Mon 14 Dec) - Blue Recycling Bin & Food Caddy. Wrong day or want to stop? binday.org/r/x7k2m9ab"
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
});
