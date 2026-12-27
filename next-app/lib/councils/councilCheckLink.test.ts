import { getCouncilCheckPath, getCouncilCheckUrl } from "./councilCheckLink";

describe("council check link", () => {
  it("gives a short path to the council's own page", () => {
    expect(getCouncilCheckPath("bury")).toBe("/c/bury");
    expect(getCouncilCheckUrl("bury")).toContain("https://www.bury.gov.uk/");
  });

  it.each(["pending", "constructor", ""])("has nothing for %p", (slug) => {
    expect(getCouncilCheckPath(slug)).toBeNull();
  });
});
