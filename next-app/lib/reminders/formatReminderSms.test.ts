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
      "Bin Day: Tomorrow (Mon 14 Dec) - Blue Recycling Bin & Food Caddy. Wrong or stop? binday.org/r/x7k2m9ab"
    );
  });

  it("strips non-GSM-7 emojis/smart punctuation and fits very long bin lists into 1 segment", () => {
    const res = formatReminderSms({
      dateStr: "2026-12-15",
      binTypes: [
        "Purple/Purple-lidded Paper & Cardboard Bin 🗑️",
        "Green Garden Waste Subscription Bin – Seasonal",
        "Black Residual Refuse Wheelie Bin",
        "Food Waste Kerbside Caddy",
        "Glass & Mixed Cans Box",
      ],
      reportToken: "tok1234567",
    });

    expect(res.encoding).toBe("GSM-7");
    expect(res.segments).toBe(1);
    expect(res.length).toBeLessThanOrEqual(160);
    expect(res.message).toContain("Bin Day: Tomorrow (Tue 15 Dec) - ");
    expect(res.message).toContain("binday.org/r/tok1234567");
  });
});
