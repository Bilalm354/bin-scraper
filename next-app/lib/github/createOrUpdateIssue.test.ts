import { createOrUpdateIssue, redactPotentialPii } from "./createOrUpdateIssue";

describe("createOrUpdateIssue", () => {
  const originalEnv = process.env;
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.resetAllMocks();
    process.env = { ...originalEnv };
    delete process.env.GITHUB_TOKEN;
    process.env.GITHUB_REPOSITORY = "Bilalm354/bin-scraper";
  });

  afterAll(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
  });

  it("redacts accidental phone numbers or emails before posting", () => {
    expect(
      redactPotentialPii("User 07700900123 and test@example.com failed")
    ).toBe("User [REDACTED_PHONE] and [REDACTED_EMAIL] failed");
  });

  it("skips cleanly when GITHUB_TOKEN is missing", async () => {
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const res = await createOrUpdateIssue({
      title: "Sync failure",
      body: "Details",
      labels: ["scraper-bug"],
      dedupKey: "sync:st-helens",
    });
    expect(res).toEqual({ action: "skipped", reason: "GITHUB_TOKEN not set" });
    warnSpy.mockRestore();
  });

  it("comments on existing open issue when dedupKey marker already exists", async () => {
    process.env.GITHUB_TOKEN = "ghp_test";
    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => [
          {
            number: 42,
            html_url: "https://github.com/Bilalm354/bin-scraper/issues/42",
            body: "<!-- dedup:sync:st-helens -->\nOld report",
          },
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ id: 1001 }),
      });

    global.fetch = mockFetch as unknown as typeof fetch;

    const res = await createOrUpdateIssue({
      title: "Sync failure for st-helens",
      body: "Repeated error",
      labels: ["scraper-bug"],
      dedupKey: "sync:st-helens",
    });

    expect(res).toEqual({
      action: "commented",
      issueNumber: 42,
      issueUrl: "https://github.com/Bilalm354/bin-scraper/issues/42",
    });
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(mockFetch.mock.calls[1][0]).toContain("/issues/42/comments");
  });

  it("creates a new issue when no matching open issue exists", async () => {
    process.env.GITHUB_TOKEN = "ghp_test";
    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => [],
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({
          number: 55,
          html_url: "https://github.com/Bilalm354/bin-scraper/issues/55",
        }),
      });

    global.fetch = mockFetch as unknown as typeof fetch;

    const res = await createOrUpdateIssue({
      title: "Boston Christmas holiday check",
      body: "Verify 2026-12-25 overrides",
      labels: ["bank-holiday-alert"],
      dedupKey: "holiday:boston:2026-12-25",
    });

    expect(res).toEqual({
      action: "created",
      issueNumber: 55,
      issueUrl: "https://github.com/Bilalm354/bin-scraper/issues/55",
    });
    const payload = JSON.parse(mockFetch.mock.calls[1][1].body as string);
    expect(payload.body).toContain("<!-- dedup:holiday:boston:2026-12-25 -->");
    expect(payload.labels).toEqual(["bank-holiday-alert"]);
  });
});
