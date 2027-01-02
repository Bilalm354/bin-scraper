import { hashOtpCode, hashPhoneForOtp } from "@/lib/auth/otp";
import { smsVerificationsTable, usersTable } from "@/db/schema";

const mockSelect = jest.fn();
const mockUpdateSetWhere = jest.fn();
const mockUpdateSet = jest.fn(() => ({ where: mockUpdateSetWhere }));
const mockUpdate: jest.Mock = jest.fn(() => ({ set: mockUpdateSet }));
const mockInsertValues = jest.fn();
const mockInsert: jest.Mock = jest.fn(() => ({ values: mockInsertValues }));

jest.mock("@/db", () => ({
  db: {
    select: (...args: unknown[]) => mockSelect(...args),
    update: (...args: unknown[]) => mockUpdate(...args),
    insert: (...args: unknown[]) => mockInsert(...args),
  },
}));

const mockInsertUser = jest.fn();
jest.mock("@/db/queries/users/insertUser", () => ({
  insertUser: (...args: unknown[]) => mockInsertUser(...args),
}));

jest.mock("@/functions/discord/postToDiscordSignUpChannel", () => ({
  postToDiscordSignUpChannel: jest.fn().mockResolvedValue(undefined),
}));

const mockPostToAlertsChannel = jest.fn();
jest.mock("@/functions/discord/postToAlertsChannel", () => ({
  postToAlertsChannel: (...args: unknown[]) => mockPostToAlertsChannel(...args),
}));

jest.mock("@/functions/sendSms", () => ({
  sendSms: jest.fn().mockResolvedValue({
    status: "dry-run",
    segments: 1,
    encoding: "GSM-7",
  }),
}));

const mockLookupCouncilByPostcode = jest.fn();
jest.mock("@/lib/councils/resolveCouncil", () => ({
  lookupCouncilByPostcode: (...args: unknown[]) =>
    mockLookupCouncilByPostcode(...args),
}));

const mockReportPendingCouncil = jest.fn();
jest.mock("@/lib/github/reportPendingCouncil", () => ({
  reportPendingCouncil: (...args: unknown[]) =>
    mockReportPendingCouncil(...args),
}));

const mockSyncNewSignUp = jest.fn();
jest.mock("@/lib/github/syncNewSignUp", () => ({
  syncNewSignUp: (...args: unknown[]) => mockSyncNewSignUp(...args),
}));

const mockIsLikelyBot = jest.fn();
jest.mock("@/lib/auth/isLikelyBot", () => ({
  isLikelyBot: () => mockIsLikelyBot(),
}));

import { sendSms } from "@/functions/sendSms";
import { requestSignupOtp, verifySignupOtpAndCreateUser } from "./smsOtp";

describe("requestSignupOtp without SMS credits", () => {
  it("alerts us that sign-ups are failing", async () => {
    mockIsLikelyBot.mockResolvedValue(false);
    mockPostToAlertsChannel.mockResolvedValue({ sent: true });
    mockSelect.mockReturnValue({
      from: () => ({ where: async () => [{ value: 0, lastHour: 0, lastDay: 0 }] }),
    });
    mockInsertValues.mockResolvedValue(undefined);
    jest
      .mocked(sendSms)
      .mockRejectedValueOnce(
        new Error('Voodoo SMS HTTP 400: {"error":{"code":21,"msg":"You have no credits"}}')
      );
    const errSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    expect((await requestSignupOtp({ phone: "07700900123" })).ok).toBe(false);
    expect(mockPostToAlertsChannel).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Out of SMS credits: sign-ups are failing",
      })
    );
    errSpy.mockRestore();
  });
});

describe("verifySignupOtpAndCreateUser", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
    process.env.OTP_SECRET = "test-otp-secret";

    const phoneHash = hashPhoneForOtp("447700900123", "test-otp-secret");
    const codeHash = hashOtpCode(phoneHash, "123456", "test-otp-secret");

    mockUpdateSetWhere.mockResolvedValue(undefined);
    mockInsertValues.mockResolvedValue(undefined);
    mockLookupCouncilByPostcode.mockResolvedValue({
      normalizedPostcode: "LE1 2NA",
      adminDistrict: "Leicester",
      adminDistrictCode: "E06000016",
      council: {
        councilSlug: "leicester",
        name: "Leicester",
        onsCode: "E06000016",
        ukbcdModule: "LeicesterCityCouncil",
        defaultUrl: "https://biffaleicester.co.uk",
        urlTemplate: null,
        requiresPostcode: false,
        requiresHouseNumber: false,
        requiresUprn: true,
        requiresWebDriver: false,
        skipGetUrl: true,
        providerMode: "ukbcd",
      },
    });

    mockSelect.mockImplementation(() => ({
      from: (table: unknown) => ({
        where: () => {
          if (table === smsVerificationsTable) {
            return {
              orderBy: () => ({
                limit: async () => [
                  {
                    id: 1,
                    phoneHash,
                    codeHash,
                    expiresAt: new Date(Date.now() + 60_000),
                    attempts: 0,
                    verifiedAt: null,
                  },
                ],
              }),
            };
          }
          if (table === usersTable) {
            return {
              limit: async () => [],
            };
          }
          return { limit: async () => [] };
        },
      }),
    }));
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  const baseInput = {
    name: "Alex Smith",
    phone: "07700900123",
    houseNumber: "1",
    street: "Kashmir Road",
    postcode: "LE1 2NA",
    uprn: "002465080586",
    consentAccepted: true,
    otpCode: "123456",
  };

  it("rejects an exact duplicate active (phone, addressKey) registration", async () => {
    mockSelect.mockImplementation(() => ({
      from: (table: unknown) => ({
        where: () => {
          if (table === smsVerificationsTable) {
            const phoneHash = hashPhoneForOtp("447700900123", "test-otp-secret");
            const codeHash = hashOtpCode(phoneHash, "123456", "test-otp-secret");
            return {
              orderBy: () => ({
                limit: async () => [
                  {
                    id: 1,
                    phoneHash,
                    codeHash,
                    expiresAt: new Date(Date.now() + 60_000),
                    attempts: 0,
                    verifiedAt: null,
                  },
                ],
              }),
            };
          }
          return {
            limit: async () => [{ id: 42 }],
          };
        },
      }),
    }));

    const res = await verifySignupOtpAndCreateUser(baseInput);

    expect(res).toEqual({
      ok: false,
      error: "This mobile number is already signed up for that address.",
    });
    expect(mockInsertUser).not.toHaveBeenCalled();
  });

  it("allows the same mobile number when signing up for a different address", async () => {
    mockInsertUser.mockResolvedValue({ id: 77 });

    const res = await verifySignupOtpAndCreateUser({
      ...baseInput,
      houseNumber: "3",
      uprn: "002465080597",
    });

    expect(res).toMatchObject({
      ok: true,
      status: "active",
      councilName: "Leicester",
    });
    expect(mockInsertUser).toHaveBeenCalledWith(
      expect.objectContaining({
        phone: "447700900123",
        councilSlug: "leicester",
        uprn: "002465080597",
        addressKey: "leicester:uprn:002465080597",
        isActive: true,
      })
    );
    expect(mockReportPendingCouncil).not.toHaveBeenCalled();
    expect(mockSyncNewSignUp).toHaveBeenCalledWith({
      userId: 77,
      addressKey: "leicester:uprn:002465080597",
    });
  });

  it.each([
    [
      { source: "linkedin", referrerHost: null, landingPath: "/" },
      { signupSource: "linkedin", signupLandingPath: "/" },
    ],
    [
      { source: "x y", referrerHost: null, landingPath: "/r/token" },
      { signupSource: null, signupLandingPath: null },
    ],
  ])("saves how they found us, and never fails over it", async (visit, saved) => {
    mockInsertUser.mockResolvedValue({ id: 79 });
    const res = await verifySignupOtpAndCreateUser({ ...baseInput, visit });
    expect(res).toMatchObject({ ok: true });
    expect(mockInsertUser).toHaveBeenCalledWith(expect.objectContaining(saved));
  });

  it("signs up people whose council is not covered yet, without activating them", async () => {
    // A GitHub outage must not lose the sign-up.
    mockReportPendingCouncil.mockRejectedValueOnce(new Error("GitHub is down"));
    const errorLog = jest.spyOn(console, "error").mockImplementation(() => {});
    mockInsertUser.mockResolvedValue({ id: 78 });
    mockLookupCouncilByPostcode.mockResolvedValueOnce({
      normalizedPostcode: "LE1 2NA",
      adminDistrict: "Newtown",
      council: null,
    });

    const res = await verifySignupOtpAndCreateUser(baseInput);

    expect(res).toMatchObject({
      ok: true,
      status: "pending_setup",
      councilName: "Newtown",
    });
    expect(mockInsertUser).toHaveBeenCalledWith(
      expect.objectContaining({ councilSlug: null, isActive: false })
    );
    expect(mockReportPendingCouncil).toHaveBeenCalledWith({
      userId: 78,
      councilSlug: null,
      councilName: "Newtown",
      reason: "not_covered",
    });
    expect(mockSyncNewSignUp).not.toHaveBeenCalled();
    errorLog.mockRestore();
  });

  it("maps a Postgres 23505 race condition on insertUser to the duplicate-address error", async () => {
    mockInsertUser.mockRejectedValue(
      Object.assign(new Error("duplicate key"), { code: "23505" })
    );

    const res = await verifySignupOtpAndCreateUser(baseInput);

    expect(res).toEqual({
      ok: false,
      error: "This mobile number is already signed up for that address.",
    });
  });
});

describe("requestSignupOtp limits", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv, OTP_SECRET: "test-otp-secret" };
    mockInsertValues.mockResolvedValue(undefined);
    mockPostToAlertsChannel.mockResolvedValue({ sent: true });
    mockIsLikelyBot.mockResolvedValue(false);
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  // Queries run in this order: this phone (hour), everyone (hour), everyone (day).
  const request = (phoneHour: number, hour: number, day: number) => {
    const counts = [phoneHour, hour, day];
    mockSelect.mockImplementation(() => ({
      from: () => ({ where: async () => [{ value: counts.shift() }] }),
    }));
    return requestSignupOtp({ phone: "07700900123" });
  };

  it("sends nothing to a bot", async () => {
    mockIsLikelyBot.mockResolvedValue(true);
    expect(await request(0, 0, 0)).toMatchObject({
      ok: false,
      error: expect.stringContaining("real person"),
    });
    expect(sendSms).not.toHaveBeenCalled();
    expect(mockInsertValues).not.toHaveBeenCalled();
  });

  it("sends without an alert when there is room", async () => {
    expect(await request(0, 98, 298)).toMatchObject({ ok: true });
    expect(sendSms).toHaveBeenCalledTimes(1);
    expect(mockPostToAlertsChannel).not.toHaveBeenCalled();
  });

  it.each([
    ["hourly", 99, 150, "in an hour"],
    ["daily", 10, 299, "in 24 hours"],
  ])("alerts on the code that reaches the %s limit", async (_n, hour, day, text) => {
    expect(await request(0, hour, day)).toMatchObject({ ok: true });
    expect(mockPostToAlertsChannel).toHaveBeenCalledTimes(1);
    expect(mockPostToAlertsChannel.mock.calls[0][0].summary).toContain(text);
  });

  it.each([
    ["this phone", 3, 10, 10],
    ["the hour", 0, 100, 150],
    ["the day", 0, 10, 300],
  ])("sends nothing once the limit for %s is used up", async (_n, phone, hour, day) => {
    expect(await request(phone, hour, day)).toMatchObject({ ok: false });
    expect(sendSms).not.toHaveBeenCalled();
    expect(mockPostToAlertsChannel).not.toHaveBeenCalled();
  });

  it("still sends the code when the Discord alert fails", async () => {
    mockPostToAlertsChannel.mockRejectedValueOnce(new Error("Discord is down"));
    expect(await request(0, 99, 150)).toMatchObject({ ok: true });
  });
});
