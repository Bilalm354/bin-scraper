import crypto from "node:crypto";

export function generateOtpCode(): string {
  return crypto.randomInt(100_000, 1_000_000).toString();
}

export function hashPhoneForOtp(normalizedPhone: string, secret: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(`phone:${normalizedPhone}`)
    .digest("hex");
}

export function hashOtpCode(
  phoneHash: string,
  code: string,
  secret: string
): string {
  return crypto
    .createHmac("sha256", secret)
    .update(`otp:${phoneHash}:${code.trim()}`)
    .digest("hex");
}

export function verifyOtpHash({
  phoneHash,
  code,
  expectedHash,
  secret,
}: {
  phoneHash: string;
  code: string;
  expectedHash: string;
  secret: string;
}): boolean {
  const cleanCode = code.trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return false;
  }
  const actualHash = hashOtpCode(phoneHash, cleanCode, secret);
  const actualBuf = Buffer.from(actualHash, "hex");
  const expectedBuf = Buffer.from(expectedHash, "hex");
  if (actualBuf.length !== expectedBuf.length || actualBuf.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}
