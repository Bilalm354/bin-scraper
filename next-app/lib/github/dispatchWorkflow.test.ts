import { dispatchWorkflow } from "./dispatchWorkflow";
import { GET } from "../../app/api/cron/trigger-sync/route";

describe("dispatchWorkflow and /api/cron/trigger-sync", () => {
  const originalEnv = process.env;
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env = { ...originalEnv, GITHUB_TOKEN: "gh-token", GITHUB_REPOSITORY: "owner/repo", CRON_SECRET: "s3cret" };
    delete process.env.DISCORD_TOKEN;
    delete process.env.DISCORD_ALERTS_WEBHOOK_URL;
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(console, "warn").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
  });

  it("POSTs a workflow_dispatch on main with the token", async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 204 });
    global.fetch = fetchMock as unknown as typeof fetch;

    await expect(dispatchWorkflow()).resolves.toEqual({ ok: true, status: 204 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.github.com/repos/owner/repo/actions/workflows/sync-schedules.yml/dispatches");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer gh-token");
    expect(JSON.parse(init.body)).toEqual({ ref: "main" });
  });

  it("passes workflow inputs on", async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 204 });
    global.fetch = fetchMock as unknown as typeof fetch;
    await dispatchWorkflow({ inputs: { only_new: "true" } });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      ref: "main",
      inputs: { only_new: "true" },
    });
  });

  it("reports a missing token without calling GitHub", async () => {
    delete process.env.GITHUB_TOKEN;
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    await expect(dispatchWorkflow()).resolves.toMatchObject({ ok: false, error: "GITHUB_TOKEN is not set" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects requests without the cron secret", async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    const res = await GET(new Request("https://x/api/cron/trigger-sync"));
    expect(res.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 200 when the dispatch succeeds", async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 204 }) as unknown as typeof fetch;
    const res = await GET(
      new Request("https://x/api/cron/trigger-sync", { headers: { authorization: "Bearer s3cret" } })
    );
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true, dispatched: "sync-schedules.yml" });
  });

  it("returns 502 when GitHub refuses the dispatch", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 403,
      text: async () => "Resource not accessible by personal access token",
    }) as unknown as typeof fetch;
    const res = await GET(
      new Request("https://x/api/cron/trigger-sync", { headers: { authorization: "Bearer s3cret" } })
    );
    expect(res.status).toBe(502);
    expect((await res.json()).error).toContain("403");
  });
});
