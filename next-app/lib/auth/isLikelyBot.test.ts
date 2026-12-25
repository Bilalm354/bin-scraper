const mockCheckBotId = jest.fn();
jest.mock("botid/server", () => ({
  checkBotId: (...args: unknown[]) => mockCheckBotId(...args),
}));

import { isLikelyBot } from "./isLikelyBot";

describe("isLikelyBot", () => {
  beforeEach(() => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("returns the verdict", async () => {
    mockCheckBotId.mockResolvedValueOnce({ isBot: true });
    expect(await isLikelyBot()).toBe(true);
    mockCheckBotId.mockResolvedValueOnce({ isBot: false });
    expect(await isLikelyBot()).toBe(false);
  });

  it("lets people through when the check fails", async () => {
    mockCheckBotId.mockRejectedValueOnce(new Error("down"));
    expect(await isLikelyBot()).toBe(false);
  });

  it("lets people through when the check hangs", async () => {
    jest.useFakeTimers();
    mockCheckBotId.mockReturnValueOnce(new Promise(() => {}));
    const result = isLikelyBot();
    await jest.advanceTimersByTimeAsync(4000);
    expect(await result).toBe(false);
  });
});
