"use server";

import crypto from "node:crypto";
import { and, count, desc, eq, gte, isNull } from "drizzle-orm";
import { db } from "@/db";
import { insertUser } from "@/db/queries/users/insertUser";
import {
  recurrenceRulesTable,
  smsVerificationsTable,
  usersTable,
} from "@/db/schema";
import { postToAlertsChannel } from "@/functions/discord/postToAlertsChannel";
import { postToDiscordSignUpChannel } from "@/functions/discord/postToDiscordSignUpChannel";
import { sendSms } from "@/functions/sendSms";
import { isOutOfCredits } from "@/functions/smsBalance";
import { isLikelyBot } from "@/lib/auth/isLikelyBot";
import {
  generateOtpCode,
  hashOtpCode,
  hashPhoneForOtp,
  verifyOtpHash,
} from "@/lib/auth/otp";
import {
  countRecentOtps,
  MAX_GLOBAL_OTPS_PER_DAY,
  MAX_GLOBAL_OTPS_PER_HOUR,
  MAX_OTPS_PER_PHONE_PER_HOUR,
} from "@/lib/auth/otpLimits";
import { lookupCouncilByPostcode } from "@/lib/councils/resolveCouncil";
import { getAuthEnv } from "@/lib/env";
import { reportPendingCouncil } from "@/lib/github/reportPendingCouncil";
import {
  buildAddressKey,
  extractPostcodeOutcode,
  normalizePropertyIdentifier,
  normalizeUkPhone,
  normalizeUkPostcode,
  tryNormalizeUkPhone,
} from "@/lib/normalize";
import {
  verifyOtpSchema,
  type VerifyOtpInput,
} from "@/lib/validation/signUpSchema";

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

export async function requestSignupOtp({
  phone,
}: {
  phone: string;
}): Promise<
  | {
      ok: true;
      mode: "sent" | "dry-run" | "blocked";
      devPreviewCode?: string;
    }
  | { ok: false; error: string }
> {
  if (await isLikelyBot()) {
    return {
      ok: false,
      error:
        "We couldn't check that you're a real person. Refresh the page, turn off any ad blocker for binday.org and try again, or email help@binday.org.",
    };
  }

  const normalizedPhone = tryNormalizeUkPhone(phone);
  if (!normalizedPhone) {
    return {
      ok: false,
      error:
        "Enter a valid UK mobile number (e.g. 07700900123 or +447700900123).",
    };
  }

  try {
    const { otpSecret } = getAuthEnv();
    const phoneHash = hashPhoneForOtp(normalizedPhone, otpSecret);
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

    const [perPhoneRow] = await db
      .select({ value: count() })
      .from(smsVerificationsTable)
      .where(
        and(
          eq(smsVerificationsTable.phoneHash, phoneHash),
          gte(smsVerificationsTable.createdAt, oneHourAgo)
        )
      );

    if ((perPhoneRow?.value ?? 0) >= MAX_OTPS_PER_PHONE_PER_HOUR) {
      return {
        ok: false,
        error:
          "Too many verification codes requested for this number. Please try again in an hour.",
      };
    }

    const { lastHour: sentThisHour, lastDay: sentToday } =
      await countRecentOtps();

    if (sentToday >= MAX_GLOBAL_OTPS_PER_DAY) {
      return {
        ok: false,
        error:
          "We've had a lot of sign-ups today and can't send more codes yet. Please try again tomorrow.",
      };
    }

    if (sentThisHour >= MAX_GLOBAL_OTPS_PER_HOUR) {
      return {
        ok: false,
        error:
          "We're getting a lot of sign-ups right now. Please try again in an hour.",
      };
    }

    const code = generateOtpCode();
    const codeHash = hashOtpCode(phoneHash, code, otpSecret);
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);

    await db.insert(smsVerificationsTable).values({
      phoneHash,
      codeHash,
      expiresAt,
      attempts: 0,
    });

    const smsResult = await sendSms({
      to: normalizedPhone,
      message: `Bin Day code: ${code}. Valid for 10 mins. Ignore if you did not request this.`,
    });

    if (smsResult.status === "blocked") {
      return {
        ok: false,
        error:
          "SMS verification is currently restricted to allowlisted test numbers.",
      };
    }

    // Alert on the code that uses up a limit, not on every blocked attempt.
    const reachedDaily = sentToday + 1 >= MAX_GLOBAL_OTPS_PER_DAY;
    if (reachedDaily || sentThisHour + 1 >= MAX_GLOBAL_OTPS_PER_HOUR) {
      await postToAlertsChannel({
        title: "Sign-up Code Limit Reached",
        summary: reachedDaily
          ? `${MAX_GLOBAL_OTPS_PER_DAY} codes sent in 24 hours. New sign-ups are blocked until older codes age out.`
          : `${MAX_GLOBAL_OTPS_PER_HOUR} codes sent in an hour. New sign-ups are blocked for up to an hour.`,
      }).catch(() => {});
    }

    const devPreviewCode =
      smsResult.status === "dry-run" && process.env.NODE_ENV !== "production"
        ? code
        : undefined;

    return {
      ok: true,
      mode: smsResult.status,
      devPreviewCode,
    };
  } catch (error) {
    console.error({
      msg: "Failed requesting signup OTP",
      error: error instanceof Error ? error.message : String(error),
    });
    if (isOutOfCredits(error)) {
      await postToAlertsChannel({
        title: "Out of SMS credits: sign-ups are failing",
        summary: "Someone could not get a sign-up code. Top up VoodooSMS.",
      }).catch(() => {});
    }
    return {
      ok: false,
      error: "Unable to send verification SMS right now. Please try again.",
    };
  }
}

export async function verifySignupOtpAndCreateUser(
  rawInput: VerifyOtpInput
): Promise<
  | {
      ok: true;
      managePath: string;
      status: "active" | "pending_setup";
      councilName: string | null;
    }
  | { ok: false; error: string }
> {
  const parsed = verifyOtpSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || "Please check your details.",
    };
  }

  try {
    const {
      name,
      phone,
      houseNumber,
      postcode,
      street,
      uprn,
      otpCode,
      recurrenceBinType,
      recurrenceNextDate,
      recurrenceIntervalDays,
      visit,
    } = parsed.data;

    const normalizedPhone = normalizeUkPhone(phone);
    const normalizedPostcode = normalizeUkPostcode(postcode);
    const normalizedHouse = normalizePropertyIdentifier(houseNumber);
    const cleanUprn = uprn?.trim() ? uprn.trim() : null;
    const cleanStreet = street?.trim() ? street.trim() : null;

    const { otpSecret } = getAuthEnv();
    const phoneHash = hashPhoneForOtp(normalizedPhone, otpSecret);

    const [latestOtp] = await db
      .select()
      .from(smsVerificationsTable)
      .where(
        and(
          eq(smsVerificationsTable.phoneHash, phoneHash),
          isNull(smsVerificationsTable.verifiedAt)
        )
      )
      .orderBy(desc(smsVerificationsTable.createdAt))
      .limit(1);

    if (!latestOtp) {
      return {
        ok: false,
        error: "No active verification code found. Please request a new code.",
      };
    }

    if (latestOtp.expiresAt.getTime() < Date.now()) {
      return {
        ok: false,
        error: "Verification code expired. Please request a new code.",
      };
    }

    if (latestOtp.attempts >= MAX_OTP_ATTEMPTS) {
      return {
        ok: false,
        error: "Too many incorrect attempts. Please request a new code.",
      };
    }

    const matches = verifyOtpHash({
      phoneHash,
      code: otpCode,
      expectedHash: latestOtp.codeHash,
      secret: otpSecret,
    });

    if (!matches) {
      await db
        .update(smsVerificationsTable)
        .set({ attempts: latestOtp.attempts + 1 })
        .where(eq(smsVerificationsTable.id, latestOtp.id));
      return {
        ok: false,
        error: "Incorrect verification code. Please check and try again.",
      };
    }

    await db
      .update(smsVerificationsTable)
      .set({ verifiedAt: new Date() })
      .where(eq(smsVerificationsTable.id, latestOtp.id));

    let lookupCouncil = null;
    let adminDistrict: string | null = null;
    try {
      const lookup = await lookupCouncilByPostcode(normalizedPostcode);
      lookupCouncil = lookup.council;
      adminDistrict = lookup.adminDistrict;
    } catch {
      // Non-fatal: user remains verified and enters pending_setup
    }

    const councilSlug = lookupCouncil?.councilSlug ?? null;
    const addressKey = buildAddressKey({
      councilSlug: councilSlug || "pending",
      uprn: cleanUprn,
      postcode: normalizedPostcode,
      houseNumber: normalizedHouse,
    });

    const hasInitialRecurrence =
      Boolean(recurrenceBinType?.trim()) && Boolean(recurrenceNextDate?.trim());

    let shouldAutoActivate = false;
    if (lookupCouncil) {
      if (lookupCouncil.providerMode === "recurrence") {
        shouldAutoActivate = hasInitialRecurrence;
      } else {
        shouldAutoActivate = !lookupCouncil.requiresUprn || Boolean(cleanUprn);
      }
    }

    const [existingUser] = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(
        and(
          eq(usersTable.phone, normalizedPhone),
          eq(usersTable.addressKey, addressKey),
          isNull(usersTable.unsubscribedAt)
        )
      )
      .limit(1);

    if (existingUser) {
      return {
        ok: false,
        error: "This mobile number is already signed up for that address.",
      };
    }

    const manageToken = crypto.randomBytes(12).toString("base64url");
    const now = new Date();

    const { id: userId } = await insertUser({
      fullName: name,
      phone: normalizedPhone,
      houseNumber: normalizedHouse,
      postcode: normalizedPostcode,
      street: cleanStreet,
      city: adminDistrict,
      councilSlug,
      uprn: cleanUprn,
      addressKey,
      phoneVerifiedAt: now,
      consentGivenAt: now,
      manageToken,
      isActive: shouldAutoActivate,
      signupSource: visit?.source ?? null,
      signupReferrer: visit?.referrerHost ?? null,
      signupLandingPath: visit?.landingPath ?? null,
    });

    if (
      lookupCouncil?.providerMode === "recurrence" &&
      councilSlug &&
      hasInitialRecurrence &&
      recurrenceBinType &&
      recurrenceNextDate
    ) {
      await db.insert(recurrenceRulesTable).values({
        addressKey,
        councilSlug,
        binType: recurrenceBinType.trim(),
        anchorDate: recurrenceNextDate.trim(),
        intervalDays: recurrenceIntervalDays ?? 14,
        isActive: true,
        notes: "Self-configured during sign-up",
      });
    }

    try {
      await postToDiscordSignUpChannel({
        userId,
        postcodeOutcode: extractPostcodeOutcode(normalizedPostcode),
        councilSlug: councilSlug ?? "pending",
      });
    } catch {
      // Non-fatal
    }

    if (!shouldAutoActivate) {
      try {
        await reportPendingCouncil({
          userId,
          councilSlug,
          councilName: lookupCouncil?.name ?? adminDistrict,
          reason: !lookupCouncil
            ? "not_covered"
            : lookupCouncil.providerMode === "recurrence"
              ? "needs_calendar"
              : "needs_uprn",
        });
      } catch (error) {
        // Non-fatal: the sign-up is saved either way
        console.error({
          msg: "Failed opening council request issue",
          userId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return {
      ok: true,
      managePath: `/r/${manageToken}`,
      status: shouldAutoActivate ? "active" : "pending_setup",
      councilName: lookupCouncil?.name ?? adminDistrict ?? null,
    };
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        error: "This mobile number is already signed up for that address.",
      };
    }
    console.error({
      msg: "Failed verifying OTP and creating user",
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      ok: false,
      error: "Unable to complete sign-up right now. Please try again.",
    };
  }
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const errObj = error as { code?: unknown; cause?: { code?: unknown } };
  return errObj.code === "23505" || errObj.cause?.code === "23505";
}
