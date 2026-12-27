import { z } from "zod";
import {
  stripInvisibleChars,
  tryNormalizePropertyIdentifier,
  tryNormalizeUkPhone,
  tryNormalizeUkPostcode,
} from "../normalize";
import { visitSourceSchema } from "../visits/visitSource";

export const signUpSchema = z.object({
  name: z
    .string()
    .transform((v) => stripInvisibleChars(v))
    .pipe(
      z
        .string()
        .min(1, "Name is required")
        .max(120, "Name must be 120 characters or fewer")
    ),
  phone: z
    .string()
    .refine(
      (v) => tryNormalizeUkPhone(v) !== null,
      "Phone number must be a valid UK mobile (e.g. 07700900123 or +447700900123)"
    ),
  houseNumber: z
    .string()
    .refine(
      (v) => tryNormalizePropertyIdentifier(v) !== null,
      "House number or property name is required (1 to 100 characters)"
    ),
  postcode: z
    .string()
    .refine(
      (v) => tryNormalizeUkPostcode(v) !== null,
      "Enter a valid UK postcode (e.g. SW1A 1AA)"
    ),
});

export type SignUpInput = z.infer<typeof signUpSchema>;

export const otpSignUpSchema = signUpSchema.extend({
  street: z
    .string()
    .transform((v) => stripInvisibleChars(v))
    .pipe(z.string().max(120, "Street must be 120 characters or fewer"))
    .optional(),
  uprn: z
    .string()
    .transform((v) => stripInvisibleChars(v).replace(/\s+/g, ""))
    .pipe(
      z
        .string()
        .refine(
          (v) => v === "" || /^\d{6,14}$/.test(v),
          "UPRN must be 6 to 14 digits if provided"
        )
    )
    .optional(),
  consentAccepted: z.boolean().refine((v) => v === true, {
    message: "Please confirm you agree to receive weekly SMS reminders",
  }),
});

export type OtpSignUpInput = z.infer<typeof otpSignUpSchema>;

export const verifyOtpSchema = otpSignUpSchema.extend({
  otpCode: z
    .string()
    .transform((v) => stripInvisibleChars(v))
    .pipe(z.string().regex(/^\d{6}$/, "Enter the 6-digit verification code")),
  recurrenceBinType: z
    .string()
    .transform((v) => stripInvisibleChars(v))
    .pipe(z.string().max(80))
    .optional(),
  recurrenceNextDate: z
    .string()
    .refine(
      (v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v),
      "Invalid date format"
    )
    .optional(),
  recurrenceIntervalDays: z.number().int().min(7).max(28).optional(),
  // A bad value is dropped: it must never stop a sign-up.
  visit: visitSourceSchema.nullish().catch(null),
});

export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
