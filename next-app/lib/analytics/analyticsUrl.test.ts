import { analyticsUrl } from "./analyticsUrl";

const at = (path: string) => analyticsUrl(`https://www.binday.org${path}`);

describe("analyticsUrl", () => {
  it("never sends a reminder token", () => {
    expect(at("/r/secret-token")).toBe("https://www.binday.org/r/[token]");
    expect(at("/r/secret-token/?a=b#c")).not.toContain("secret-token");
  });

  it("counts shared links separately", () => {
    expect(at("/?ref=share")).toBe("https://www.binday.org/shared");
    expect(at("/bins/boston?ref=share")).toBe(
      "https://www.binday.org/shared/bins/boston"
    );
  });

  it("drops other queries and leaves normal pages alone", () => {
    expect(at("/bins/boston?x=1#y")).toBe("https://www.binday.org/bins/boston");
    expect(at("/")).toBe("https://www.binday.org/");
  });
});
