import { z } from "zod";
import {
  stripInvisibleChars,
  tryNormalizePropertyIdentifier,
  tryNormalizeUkPhone,
  tryNormalizeUkPostcode,
} from "../normalize";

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
  email: z
    .string()
    .transform((v) => stripInvisibleChars(v).toLowerCase())
    .pipe(z.string().email("Invalid email format")),
  phone: z
    .string()
    .refine(
      (v) => tryNormalizeUkPhone(v) !== null,
      "Phone number must be a valid UK mobile (e.g. 07478304740 or +447478304740)"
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
      "Enter a valid UK postcode (e.g. PE21 8RG)"
    ),
});

export type SignUpInput = z.infer<typeof signUpSchema>;
