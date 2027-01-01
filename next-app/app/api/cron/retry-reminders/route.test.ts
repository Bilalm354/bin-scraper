/** @jest-environment node */
import { checkSmsBalance } from "@/functions/smsBalance";
import { sendReminders } from "@/lib/reminders/sendReminders";
import { GET } from "./route";

jest.mock("@/functions/smsBalance", () => ({ checkSmsBalance: jest.fn() }));
jest.mock("@/lib/reminders/sendReminders", () => ({ sendReminders: jest.fn() }));

describe("GET /api/cron/retry-reminders", () => {
  const originalEnv = process.env;
  beforeEach(() => {
    jest.resetAllMocks();
    process.env = { ...originalEnv, CRON_SECRET: "s3cret" };
  });
  afterAll(() => {
    process.env = originalEnv;
  });

  const call = (token: string) =>
    GET(
      new Request("https://binday.org/api/cron/retry-reminders", {
        headers: { authorization: `Bearer ${token}` },
      })
    );

  it("sends nothing without the secret", async () => {
    expect((await call("wrong!")).status).toBe(401);
    expect(sendReminders).not.toHaveBeenCalled();
    expect(checkSmsBalance).not.toHaveBeenCalled();
  });

  it("still checks the balance when the reminders fail", async () => {
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    jest.mocked(sendReminders).mockRejectedValue(new Error("db down"));
    expect((await call("s3cret")).status).toBe(500);
    expect(sendReminders).toHaveBeenCalledWith({ isRetry: true });
    expect(checkSmsBalance).toHaveBeenCalled();
    spy.mockRestore();
  });
});
