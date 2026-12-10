import {
  createAdminSessionToken,
  verifyAdminPassword,
  verifyAdminSessionToken,
} from "./adminAuth";

describe("adminAuth", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it("fails closed when ADMIN_PASSWORD is unset", () => {
    delete process.env.ADMIN_PASSWORD;
    expect(verifyAdminPassword("anything")).toBe(false);
    expect(verifyAdminSessionToken("abc.def", undefined)).toBe(false);
  });

  it("verifies passwords and signs/validates expiring session tokens", () => {
    process.env.ADMIN_PASSWORD = "super-secret-password";
    expect(verifyAdminPassword("super-secret-password")).toBe(true);
    expect(verifyAdminPassword("wrong-password")).toBe(false);

    const now = 1_700_000_000_000;
    const token = createAdminSessionToken("super-secret-password", now);
    expect(
      verifyAdminSessionToken(token, "super-secret-password", now + 1000)
    ).toBe(true);
    expect(
      verifyAdminSessionToken(token, "wrong-secret", now + 1000)
    ).toBe(false);
    expect(
      verifyAdminSessionToken(token, "super-secret-password", now + 13 * 3600 * 1000)
    ).toBe(false);
  });
});
