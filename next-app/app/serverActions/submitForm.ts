"use server";

import crypto from "node:crypto";
import { insertUser } from "@/db/queries/users/insertUser";
import { postToDiscordSignUpChannel } from "@/functions/discord/postToDiscordSignUpChannel";
import {
  buildAddressKey,
  extractPostcodeOutcode,
  normalizePropertyIdentifier,
  normalizeUkPhone,
  normalizeUkPostcode,
} from "@/lib/normalize";
import { signUpSchema, type SignUpInput } from "@/lib/validation/signUpSchema";

export type SubmitFormResult =
  | { ok: true }
  | { ok: false; error: string };

export async function submitForm(
  rawInput: SignUpInput
): Promise<SubmitFormResult> {
  const parsed = signUpSchema.safeParse(rawInput);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      ok: false,
      error: firstIssue?.message || "Please check your details and try again.",
    };
  }

  try {
    const { name, email, phone, houseNumber, postcode } = parsed.data;
    const normalizedPhone = normalizeUkPhone(phone);
    const normalizedPostcode = normalizeUkPostcode(postcode);
    const normalizedHouse = normalizePropertyIdentifier(houseNumber);
    const manageToken = crypto.randomBytes(12).toString("base64url");
    const addressKey = buildAddressKey({
      councilSlug: "pending",
      postcode: normalizedPostcode,
      houseNumber: normalizedHouse,
    });

    const { id: userId } = await insertUser({
      fullName: name,
      emailAddress: email,
      phone: normalizedPhone,
      houseNumber: normalizedHouse,
      postcode: normalizedPostcode,
      addressKey,
      manageToken,
      consentGivenAt: new Date(),
      isActive: false,
    });

    try {
      await postToDiscordSignUpChannel({
        userId,
        postcodeOutcode: extractPostcodeOutcode(normalizedPostcode),
      });
    } catch {
      // Non-fatal: sign-up already persisted in database
    }

    return { ok: true };
  } catch (error) {
    console.error({
      msg: "Failed to submit sign-up form",
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      ok: false,
      error: "Unable to save your sign-up right now. Please try again shortly.",
    };
  }
}
