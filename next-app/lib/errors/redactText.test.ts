import { redactText } from "./redactText";

describe("redactText", () => {
  it.each([
    ["bad number 447700900123", "bad number [number]"],
    ["bad number +44 7700 900 123", "bad number [number]"],
    ["no match for SW1A 1AA", "no match for [postcode]"],
    ["sent to jo@example.com", "sent to [email]"],
    ["GET https://a.uk/x?uprn=123&p=1 failed", "GET https://a.uk/x?[query] failed"],
    ["open binday.org/r/aB_9-xyz", "open binday.org/r/[token]"],
  ])("redacts %s", (raw, expected) => {
    expect(redactText(raw)).toBe(expected);
  });

  it("keeps the useful part", () => {
    const text =
      'Voodoo SMS HTTP 400: {"error":{"code":21,"msg":"You have no credits"}} on 2027-01-02';
    expect(redactText(text)).toBe(text);
  });

  it("limits the length", () => {
    expect(redactText("a".repeat(900))).toHaveLength(500);
  });
});
