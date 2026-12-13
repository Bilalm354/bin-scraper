import { postToAlertsChannel } from "./postToAlertsChannel";
import { clearAlertsChannelCache, resolveAlertsChannel } from "./resolveAlertsChannel";

type Route = { match: (url: string, init?: RequestInit) => boolean; status: number; body?: unknown };

function mockDiscord(routes: Route[]) {
  const fn = jest.fn(async (url: string, init?: RequestInit) => {
    const route = routes.find((r) => r.match(url, init));
    if (!route) throw new Error(`Unexpected fetch ${init?.method ?? "GET"} ${url}`);
    return {
      ok: route.status < 400,
      status: route.status,
      statusText: "",
      json: async () => route.body,
      text: async () => JSON.stringify(route.body ?? ""),
    };
  });
  global.fetch = fn as unknown as typeof fetch;
  return fn;
}

const get = (suffix: string) => (url: string, init?: RequestInit) =>
  url.endsWith(suffix) && (init?.method ?? "GET") === "GET";
const post = (suffix: string) => (url: string, init?: RequestInit) =>
  url.endsWith(suffix) && init?.method === "POST";

describe("resolveAlertsChannel", () => {
  const originalEnv = process.env;
  const originalFetch = global.fetch;

  beforeEach(() => {
    clearAlertsChannelCache();
    process.env = { ...originalEnv, DISCORD_TOKEN: "bot-token", DISCORD_NEW_SIGN_UP_CHANNEL_ID: "111" };
    delete process.env.DISCORD_ALERTS_CHANNEL_ID;
    delete process.env.DISCORD_ALERTS_WEBHOOK_URL;
    jest.spyOn(console, "warn").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());
  afterAll(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
  });

  it("uses DISCORD_ALERTS_CHANNEL_ID when it is set, without calling Discord", async () => {
    process.env.DISCORD_ALERTS_CHANNEL_ID = "999";
    const fetchMock = mockDiscord([]);
    await expect(resolveAlertsChannel()).resolves.toEqual({ channelId: "999", how: "configured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns null when there is no bot token or sign-up channel", async () => {
    delete process.env.DISCORD_TOKEN;
    mockDiscord([]);
    await expect(resolveAlertsChannel()).resolves.toBeNull();
  });

  it("finds an alerts-like channel in the sign-up channel's server", async () => {
    mockDiscord([
      { match: get("/channels/111"), status: 200, body: { guild_id: "g1" } },
      {
        match: get("/guilds/g1/channels"),
        status: 200,
        body: [
          { id: "111", name: "new-sign-ups", type: 0 },
          { id: "222", name: "errors", type: 0 },
          { id: "333", name: "Voice", type: 2 },
        ],
      },
    ]);
    await expect(resolveAlertsChannel()).resolves.toEqual({ channelId: "222", how: "found-by-name" });
  });

  it("creates #bin-alerts when no alerts channel exists", async () => {
    const fetchMock = mockDiscord([
      { match: get("/channels/111"), status: 200, body: { guild_id: "g1" } },
      {
        match: get("/guilds/g1/channels"),
        status: 200,
        body: [{ id: "111", name: "new-sign-ups", type: 0, parent_id: "cat" }],
      },
      { match: post("/guilds/g1/channels"), status: 201, body: { id: "444" } },
    ]);
    await expect(resolveAlertsChannel()).resolves.toEqual({ channelId: "444", how: "created" });
    const createCall = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(createCall![1]!.body as string)).toMatchObject({ name: "bin-alerts", parent_id: "cat" });
  });

  it("falls back to the sign-up channel with an [ALERT] prefix when the bot cannot create channels", async () => {
    const fetchMock = mockDiscord([
      { match: get("/channels/111"), status: 200, body: { guild_id: "g1" } },
      { match: get("/guilds/g1/channels"), status: 200, body: [{ id: "111", name: "new-sign-ups", type: 0 }] },
      { match: post("/guilds/g1/channels"), status: 403, body: { message: "Missing Permissions" } },
      { match: post("/channels/111/messages"), status: 200, body: {} },
    ]);

    const result = await postToAlertsChannel({ title: "Sync failed", summary: "croydon" });

    expect(result).toEqual({ sent: true, target: "bot" });
    const sendCall = fetchMock.mock.calls.find(([url]) => url.endsWith("/channels/111/messages"));
    expect(JSON.parse(sendCall![1]!.body as string).embeds[0].title).toBe("🚨 [ALERT] Sync failed");
  });

  it("looks the channel up once per run", async () => {
    const fetchMock = mockDiscord([
      { match: get("/channels/111"), status: 200, body: { guild_id: "g1" } },
      { match: get("/guilds/g1/channels"), status: 200, body: [{ id: "222", name: "alerts", type: 0 }] },
    ]);
    await resolveAlertsChannel();
    await resolveAlertsChannel();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
