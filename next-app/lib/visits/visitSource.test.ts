import nextConfig from "../../next.config";
import {
  getDevice,
  getVisitSource,
  SHORT_LINK_SOURCES,
  visitSourceSchema,
} from "./visitSource";

const visit = (path: string, referrer = "") =>
  getVisitSource(`https://www.binday.org${path}`, referrer);

describe("getVisitSource", () => {
  it.each([
    ["android-app://com.google.android.googlequicksearchbox/", "google"],
    ["https://www.google.co.uk/", "google"],
    ["https://www.linkedin.com/", "linkedin"],
    ["android-app://com.linkedin.android/", "linkedin"],
    ["https://lnkd.in/abc", "linkedin"],
    ["https://m.facebook.com/", "facebook"],
    ["https://t.co/abc", "x"],
    ["https://someblog.example/post", "other"],
    ["https://notgoogle.com/", "other"],
    ["", "direct"],
    ["not a url", "direct"],
  ])("reads %s as %s", (referrer, source) => {
    expect(visit("/", referrer)?.source).toBe(source);
  });

  it("trusts a tagged link over the referring site", () => {
    expect(visit("/?ref=linkedin", "https://www.google.com/")).toEqual({
      source: "linkedin",
      referrerHost: "www.google.com",
      landingPath: "/",
    });
    expect(visit("/?utm_source=Newsletter")?.source).toBe("newsletter");
    expect(visit("/bins/boston?ref=share")).toMatchObject({
      source: "neighbour",
      landingPath: "/bins/boston",
    });
  });

  it("ignores tags that are not a plain name", () => {
    expect(visit("/?ref=a@b.com")?.source).toBe("direct");
    expect(visit(`/?ref=${"a".repeat(41)}`)?.source).toBe("direct");
  });

  it("does not count our own site as a source", () => {
    expect(visit("/", "https://binday.org/bins")).toMatchObject({
      source: "direct",
      referrerHost: null,
    });
  });

  it("never returns a private page", () => {
    expect(visit("/r/secret-token")).toBeNull();
    expect(visit("/admin")).toBeNull();
    expect(
      visitSourceSchema.safeParse({
        source: "direct",
        referrerHost: null,
        landingPath: "/r/secret-token",
      }).success
    ).toBe(false);
  });
});

it("sends every short link to the homepage with its tag", async () => {
  const redirects = await nextConfig.redirects!();
  for (const source of SHORT_LINK_SOURCES) {
    const redirect = redirects.find((r) => r.source === `/${source}`);
    expect(visit(redirect!.destination)?.source).toBe(source);
  }
});

it("tells bots, phones and computers apart", () => {
  expect(getDevice("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe("bot");
  expect(getDevice("")).toBe("bot");
  expect(getDevice("Mozilla/5.0 (Linux; Android 15) Mobile Safari")).toBe("mobile");
  expect(getDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X)")).toBe("desktop");
});
