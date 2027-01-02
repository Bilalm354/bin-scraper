import { checkSmsBalance, isOutOfCredits } from "./smsBalance";

const NO_CREDITS = '{"error":{"code":21,"msg":"You have no credits"}}';

describe("isOutOfCredits", () => {
  it("recognises the error that sendSms throws", () => {
    expect(
      isOutOfCredits(new Error(`Voodoo SMS HTTP 400 Bad Request: ${NO_CREDITS}`))
    ).toBe(true);
    expect(isOutOfCredits(new Error("Voodoo SMS HTTP 401"))).toBe(false);
  });
});

describe("checkSmsBalance", () => {
  const originalEnv = process.env;
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env = { ...originalEnv, SMS_MODE: "live", VOODOO_SMS_API_KEY: "k" };
    jest.spyOn(console, "info").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  const run = async (status: number, body: string, days: number | null = 90) => {
    const fetchMock = jest.fn(async () => ({
      ok: status < 400,
      status,
      text: async () => body,
    }));
    global.fetch = fetchMock as unknown as typeof fetch;
    const alertFn = jest.fn(async () => ({ sent: true }));
    return { credits: await checkSmsBalance(alertFn, async () => days), alertFn, fetchMock };
  };

  it("stays quiet with plenty of credits", async () => {
    const { credits, alertFn } = await run(200, '{"amount":256}');
    expect(credits).toBe(256);
    expect(alertFn).not.toHaveBeenCalled();
  });

  it.each([
    [200, '{"amount":12}', 12],
    [400, NO_CREDITS, 0],
  ])("warns when credits are low (HTTP %s)", async (status, body, expected) => {
    const { credits, alertFn } = await run(status, body);
    expect(credits).toBe(expected);
    expect(alertFn).toHaveBeenCalledWith(
      expect.objectContaining({ title: "SMS credits are low" })
    );
  });

  it("warns when a larger balance will not last", async () => {
    const { alertFn } = await run(200, '{"amount":300}', 9);
    expect(alertFn).toHaveBeenCalledWith(
      expect.objectContaining({
        summary: expect.stringContaining("300 credits left on VoodooSMS, about 9 days."),
      })
    );
  });

  it.each([
    [401, "{}"],
    [200, "{}"],
  ])("warns when the balance cannot be read (HTTP %s)", async (status, body) => {
    const { credits, alertFn } = await run(status, body);
    expect(credits).toBeNull();
    expect(alertFn).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Could not read the SMS balance" })
    );
  });

  it("does nothing outside live mode", async () => {
    process.env.SMS_MODE = "dry-run";
    const { fetchMock } = await run(200, '{"amount":1}');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
