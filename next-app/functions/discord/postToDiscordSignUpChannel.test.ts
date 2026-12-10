import { postToDiscordSignUpChannel } from "./postToDiscordSignUpChannel";
import { postToAlertsChannel } from "./postToAlertsChannel";

describe("Discord notifications", () => {
  const originalEnv = process.env;
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.resetAllMocks();
    process.env = { ...originalEnv };
    delete process.env.DISCORD_SIGNUPS_WEBHOOK_URL;
    delete process.env.DISCORD_ALERTS_WEBHOOK_URL;
    delete process.env.DISCORD_TOKEN;
    delete process.env.DISCORD_NEW_SIGN_UP_CHANNEL_ID;
    delete process.env.DISCORD_ALERTS_CHANNEL_ID;
  });

  afterAll(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
  });

  it("posts a zero-PII embed to the webhook URL when configured", async () => {
    process.env.DISCORD_SIGNUPS_WEBHOOK_URL =
      "https://discord.com/api/webhooks/123/abc";

    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 204,
      statusText: "No Content",
    });
    global.fetch = mockFetch as unknown as typeof fetch;

    const result = await postToDiscordSignUpChannel({
      userId: 42,
      postcodeOutcode: "PE21",
      councilSlug: "boston",
    });

    expect(result).toEqual({ sent: true, target: "webhook" });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe("https://discord.com/api/webhooks/123/abc");
    const body = JSON.parse(init.body as string);
    const serialized = JSON.stringify(body);
    expect(serialized).toContain("42");
    expect(serialized).toContain("PE21");
    expect(serialized).toContain("boston");
    expect(serialized).not.toContain("Phone");
    expect(serialized).not.toContain("Email");
  });

  it("falls back to Discord Bot REST API when webhook URL is absent", async () => {
    process.env.DISCORD_TOKEN = "bot-token-secret";
    process.env.DISCORD_NEW_SIGN_UP_CHANNEL_ID = "999888777";

    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
    });
    global.fetch = mockFetch as unknown as typeof fetch;

    const result = await postToDiscordSignUpChannel({
      userId: 7,
      postcodeOutcode: "NW1",
    });

    expect(result).toEqual({ sent: true, target: "bot" });
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe("https://discord.com/api/v10/channels/999888777/messages");
    expect(init.headers).toMatchObject({
      "Content-Type": "application/json",
      Authorization: "Bot bot-token-secret",
    });
  });

  it("no-ops cleanly without throwing when Discord is unconfigured or fails", async () => {
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const unconfigured = await postToAlertsChannel({
      title: "Sync failure",
      summary: "1 council failed",
    });
    expect(unconfigured).toEqual({ sent: false });
    warnSpy.mockRestore();

    process.env.DISCORD_ALERTS_WEBHOOK_URL =
      "https://discord.com/api/webhooks/123/err";
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 500,
      statusText: "Server Error",
      text: async () => "boom",
    }) as unknown as typeof fetch;
    const errSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    const failed = await postToAlertsChannel({
      title: "Sync failure",
      summary: "1 council failed",
    });
    expect(failed).toEqual({ sent: false });
    errSpy.mockRestore();
  });
});
