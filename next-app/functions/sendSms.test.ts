import { calculateSmsSegments, sendSms } from "./sendSms";

describe("calculateSmsSegments", () => {
  it("treats <=160 GSM-7 chars as 1 segment", () => {
    const info = calculateSmsSegments("Bin Day: Tomorrow (Mon 14 Dec) - Blue Bin.");
    expect(info.encoding).toBe("GSM-7");
    expect(info.segments).toBe(1);
  });

  it("splits >160 GSM-7 chars across multiple segments", () => {
    const msg = "a".repeat(161);
    const info = calculateSmsSegments(msg);
    expect(info.encoding).toBe("GSM-7");
    expect(info.length).toBe(161);
    expect(info.segments).toBe(2);
  });

  it("switches to UCS-2 when emoji or non-GSM chars are present", () => {
    const msg = "Bin Day tomorrow 🗑️";
    const info = calculateSmsSegments(msg);
    expect(info.encoding).toBe("UCS-2");
    expect(info.segments).toBe(1);

    const longUcs2 = "🗑️".repeat(40); // length 80 > 70
    expect(calculateSmsSegments(longUcs2).segments).toBe(2);
  });
});

describe("sendSms safety guardrails", () => {
  const originalEnv = process.env;
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.resetAllMocks();
    process.env = { ...originalEnv };
    delete process.env.SMS_MODE;
    delete process.env.SMS_TEST_ALLOWLIST;
    delete process.env.VOODOO_SMS_API_KEY;
    delete process.env.DISCORD_TEST_WEBHOOK_URL;
    delete process.env.DISCORD_SENT_WEBHOOK_URL;
    delete process.env.DISCORD_TOKEN;
    global.fetch = jest.fn() as unknown as typeof fetch;
  });

  afterAll(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
  });

  it("defaults to dry-run when SMS_MODE is unset and never calls Voodoo SMS", async () => {
    const infoSpy = jest.spyOn(console, "info").mockImplementation(() => {});
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

    const result = await sendSms({
      to: "07478304740",
      message: "Test reminder",
      userId: 1,
    });

    expect(result).toEqual({
      status: "dry-run",
      segments: 1,
      encoding: "GSM-7",
      reason: "SMS_MODE=dry-run",
    });
    expect(global.fetch).not.toHaveBeenCalled();

    infoSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it("blocks recipients not on SMS_TEST_ALLOWLIST in test mode", async () => {
    process.env.SMS_MODE = "test";
    process.env.SMS_TEST_ALLOWLIST = "447478304740";
    process.env.VOODOO_SMS_API_KEY = "test-key";

    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

    const result = await sendSms({
      to: "07999999999",
      message: "Hello",
      userId: 9,
    });

    expect(result.status).toBe("blocked");
    expect(result.reason).toContain("SMS_TEST_ALLOWLIST");
    expect(global.fetch).not.toHaveBeenCalled();

    warnSpy.mockRestore();
  });

  it("blocks ALL recipients in test mode if SMS_TEST_ALLOWLIST is empty", async () => {
    process.env.SMS_MODE = "test";
    process.env.SMS_TEST_ALLOWLIST = "";
    process.env.VOODOO_SMS_API_KEY = "test-key";

    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

    const result = await sendSms({
      to: "07478304740",
      message: "Hello",
      userId: 1,
    });

    expect(result.status).toBe("blocked");
    expect(global.fetch).not.toHaveBeenCalled();

    warnSpy.mockRestore();
  });

  it("sends to allowlisted number in test mode with proper headers and normalized phone", async () => {
    process.env.SMS_MODE = "test";
    process.env.SMS_TEST_ALLOWLIST = "07478304740";
    process.env.VOODOO_SMS_API_KEY = "voodoo-secret";

    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ messages: [{ id: "msg-123" }] }),
    });
    global.fetch = mockFetch as unknown as typeof fetch;

    const result = await sendSms({
      to: "+44 7478 304 740\u202C",
      message: "Bin Day: Tomorrow - Blue Bin",
      userId: 1,
      collectionDate: "2026-12-14",
    });

    expect(result).toEqual({
      status: "sent",
      segments: 1,
      encoding: "GSM-7",
      providerMessageId: "msg-123",
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe("https://api.voodoosms.com/sendsms");
    expect(init.headers).toEqual({
      "Content-Type": "application/json",
      Authorization: "Bearer voodoo-secret",
    });
    expect(JSON.parse(init.body as string)).toEqual({
      from: "Bin Day",
      to: "447478304740",
      msg: "Bin Day: Tomorrow - Blue Bin",
    });

    warnSpy.mockRestore();
  });

  it("refuses live mode when NODE_ENV is not production", async () => {
    process.env.SMS_MODE = "live";
    process.env.VOODOO_SMS_API_KEY = "voodoo-secret";
    (process.env as Record<string, string | undefined>).NODE_ENV = "test";

    await expect(
      sendSms({ to: "07478304740", message: "Hi" })
    ).rejects.toThrow("Refusing to send live SMS outside NODE_ENV=production");
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("allows live mode when NODE_ENV=production and throws on API/HTTP failures", async () => {
    process.env.SMS_MODE = "live";
    process.env.VOODOO_SMS_API_KEY = "voodoo-secret";
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      statusText: "Unauthorized",
      text: async () => "Invalid API key",
    }) as unknown as typeof fetch;

    await expect(
      sendSms({ to: "07478304740", message: "Hi" })
    ).rejects.toThrow("Voodoo SMS HTTP 401");

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ error: { msg: "Insufficient credits" } }),
    }) as unknown as typeof fetch;

    await expect(
      sendSms({ to: "07478304740", message: "Hi" })
    ).rejects.toThrow("Insufficient credits");
  });
});
