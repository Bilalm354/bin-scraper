import { withRetry } from "./fetchForAddress";

describe("withRetry", () => {
  it("retries transient failures with exponential backoff and resolves on success", async () => {
    const delays: number[] = [];
    let attempts = 0;

    const result = await withRetry(
      async () => {
        attempts += 1;
        if (attempts < 3) {
          throw new Error("Upstream timeout");
        }
        return "ok";
      },
      {
        maxAttempts: 3,
        baseDelayMs: 100,
        sleep: async (ms) => {
          delays.push(ms);
        },
      }
    );

    expect(result).toBe("ok");
    expect(attempts).toBe(3);
    expect(delays).toEqual([100, 200]);
  });

  it("does not retry deterministic validation/configuration errors", async () => {
    let attempts = 0;
    await expect(
      withRetry(
        async () => {
          attempts += 1;
          throw new Error("No active recurrence rules configured");
        },
        {
          maxAttempts: 3,
          sleep: async () => {},
        }
      )
    ).rejects.toThrow("No active recurrence rules configured");
    expect(attempts).toBe(1);
  });
});
