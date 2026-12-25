import { formatReminderSms } from "./formatReminderSms";
import {
  sampleReminderBody,
  SAMPLE_BINS,
  SAMPLE_LINK,
  SAMPLE_TOKEN,
} from "./sampleReminder";

describe("sampleReminderBody", () => {
  it("matches the real reminder text word for word", () => {
    const dateStr = "2026-12-26";
    const real = formatReminderSms({
      dateStr,
      binTypes: SAMPLE_BINS,
      reportToken: SAMPLE_TOKEN,
    });
    expect(sampleReminderBody(dateStr) + SAMPLE_LINK).toBe(real.message);
  });

  it("shows the correct weekday for the date", () => {
    expect(sampleReminderBody("2026-12-17")).toContain("(Thu 17 Dec)");
  });
});
