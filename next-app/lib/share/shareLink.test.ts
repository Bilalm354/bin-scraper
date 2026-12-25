import { buildShare } from "./shareLink";

describe("buildShare", () => {
  it("links to the council's page when there is one", () => {
    const share = buildShare("boston");
    expect(share.url).toBe("https://www.binday.org/bins/boston?ref=share");
    expect(share.text).toContain("in Boston");
  });

  it("falls back to the homepage", () => {
    expect(buildShare("aberdeen-city").url).toBe(
      "https://www.binday.org/?ref=share"
    );
    expect(buildShare(null).text).not.toContain(" in ");
  });
});
