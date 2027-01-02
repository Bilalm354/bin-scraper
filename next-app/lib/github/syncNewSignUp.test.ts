import { syncNewSignUp } from "./syncNewSignUp";

describe("syncNewSignUp", () => {
  const originalEnv = process.env;
  beforeEach(() => {
    process.env = { ...originalEnv, VERCEL_ENV: "production" };
  });
  afterEach(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  const signUp = { userId: 5, addressKey: "secret-address" };
  const run = async (dates: boolean, result = { ok: true, error: "" }) => {
    const dispatchFn = jest.fn(async () => result);
    const started = await syncNewSignUp(signUp, {
      hasDatesFn: async () => dates,
      dispatchFn,
    });
    return { started, dispatchFn };
  };

  it("starts a sync without naming the household", async () => {
    const { started, dispatchFn } = await run(false);
    expect(started).toBe(true);
    expect(dispatchFn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(dispatchFn.mock.calls)).not.toContain("secret-address");
    expect(dispatchFn).toHaveBeenCalledWith(
      expect.objectContaining({ inputs: { only_new: "true" } })
    );
  });

  it("does nothing when the address already has dates", async () => {
    expect((await run(true)).dispatchFn).not.toHaveBeenCalled();
  });

  it("does nothing on previews", async () => {
    process.env.VERCEL_ENV = "preview";
    expect((await run(false)).dispatchFn).not.toHaveBeenCalled();
  });

  it("does not break the sign-up when GitHub refuses", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    const { started } = await run(false, { ok: false, error: "403" });
    expect(started).toBe(false);
  });
});
