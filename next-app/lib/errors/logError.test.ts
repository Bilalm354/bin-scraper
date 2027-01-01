const mockCount = jest.fn();
const mockValues = jest.fn();
jest.mock("../../db", () => ({
  db: {
    $count: (...args: unknown[]) => mockCount(...args),
    insert: () => ({ values: (...args: unknown[]) => mockValues(...args) }),
  },
}));

import { logError, MAX_ERRORS_SAVED_PER_HOUR } from "./logError";

describe("logError", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetAllMocks();
    mockCount.mockResolvedValue(0);
    process.env = { ...originalEnv, DATABASE_URL: "postgres://test" };
    delete process.env.VERCEL_ENV;
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  it("saves a redacted copy", async () => {
    await logError("Send failed", new Error("bad 447700900123"), { userId: 7 });
    expect(mockValues).toHaveBeenCalledWith({
      message: "Send failed",
      detail: "bad [number]",
      userId: 7,
    });
  });

  it("never throws when the database is down", async () => {
    mockCount.mockRejectedValue(new Error("down"));
    await expect(logError("x", "y")).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();
  });

  it("stops saving in a flood", async () => {
    mockCount.mockResolvedValue(MAX_ERRORS_SAVED_PER_HOUR);
    await logError("x", "y");
    expect(mockValues).not.toHaveBeenCalled();
  });

  it("saves nothing from previews", async () => {
    process.env.VERCEL_ENV = "preview";
    await logError("x", "y");
    expect(mockValues).not.toHaveBeenCalled();
  });
});
