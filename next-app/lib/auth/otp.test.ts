import {
  generateOtpCode,
  hashOtpCode,
  hashPhoneForOtp,
  verifyOtpHash,
} from "./otp";

describe("OTP auth helpers", () => {
  const secret = "test-otp-secret";

  it("generates 6-digit numeric OTP codes", () => {
    for (let i = 0; i < 20; i++) {
      const code = generateOtpCode();
      expect(code).toMatch(/^\d{6}$/);
    }
  });

  it("hashes phones and verifies matching OTP codes in constant time", () => {
    const phoneHash = hashPhoneForOtp("447700900999", secret);
    const code = "482913";
    const expectedHash = hashOtpCode(phoneHash, code, secret);

    expect(
      verifyOtpHash({ phoneHash, code: "482913", expectedHash, secret })
    ).toBe(true);
    expect(
      verifyOtpHash({ phoneHash, code: "000000", expectedHash, secret })
    ).toBe(false);
    expect(
      verifyOtpHash({ phoneHash, code: "not6dg", expectedHash, secret })
    ).toBe(false);
    expect(
      verifyOtpHash({
        phoneHash: hashPhoneForOtp("447999999999", secret),
        code: "482913",
        expectedHash,
        secret,
      })
    ).toBe(false);
  });
});
