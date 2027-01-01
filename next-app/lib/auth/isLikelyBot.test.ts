const mockCheckBotId = jest.fn();
jest.mock("botid/server", () => ({
  checkBotId: (...args: unknown[]) => mockCheckBotId(...args),
}));

const mockRecord = jest.fn();
jest.mock("./botCheckBlocks", () => ({
  recordBotCheckBlock: () => mockRecord(),
}));

jest.mock("../errors/logError", () => ({ logError: jest.fn() }));

import { isLikelyBot } from "./isLikelyBot";

describe("isLikelyBot", () => {
  beforeEach(() => {
    mockRecord.mockReset().mockResolvedValue(undefined);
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
    expect(mockRecord).toHaveBeenCalledTimes(1);
  });

  it("still blocks a bot when saving the block fails", async () => {
    mockRecord.mockRejectedValueOnce(new Error("db down"));
    mockCheckBotId.mockResolvedValueOnce({ isBot: true });
    expect(await isLikelyBot()).toBe(true);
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
