import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getAuthEnv } from "../env";

export const ADMIN_COOKIE_NAME = "binday_admin_session";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function sha256(value: string): Buffer {
  return crypto.createHash("sha256").update(value).digest();
}

export function verifyAdminPassword(candidate: string): boolean {
  const { adminPassword } = getAuthEnv();
  if (!adminPassword || !candidate) {
    return false;
  }
  return crypto.timingSafeEqual(sha256(candidate), sha256(adminPassword));
}

function signPayload(payloadB64: string, secret: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(payloadB64)
    .digest("base64url");
}

export function createAdminSessionToken(
  secret: string,
  nowMs: number = Date.now()
): string {
  const payload = JSON.stringify({
    exp: nowMs + SESSION_TTL_MS,
    nonce: crypto.randomBytes(8).toString("base64url"),
  });
  const payloadB64 = Buffer.from(payload, "utf8").toString("base64url");
  const sig = signPayload(payloadB64, secret);
  return `${payloadB64}.${sig}`;
}

export function verifyAdminSessionToken(
  token: string | undefined,
  secret: string | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!token || !secret) {
    return false;
  }
  const parts = token.split(".");
  if (parts.length !== 2) {
    return false;
  }
  const [payloadB64, providedSig] = parts;
  const expectedSig = signPayload(payloadB64, secret);

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return false;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as { exp?: unknown };
    return typeof parsed.exp === "number" && parsed.exp > nowMs;
  } catch {
    return false;
  }
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const { adminPassword } = getAuthEnv();
  if (!adminPassword) {
    return false;
  }
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminSessionToken(token, adminPassword);
}

export async function requireAdminSession(): Promise<void> {
  const ok = await isAdminAuthenticated();
  if (!ok) {
    throw new Error("Unauthorized");
  }
}
