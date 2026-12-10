const INVISIBLE_OR_CONTROL_REGEX = /[\p{Cf}\x00-\x1F\x7F]/gu;
const UK_MOBILE_REGEX = /^447\d{9}$/;
const UK_POSTCODE_REGEX = /^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/;

/**
 * Removes zero-width characters, bidirectional formatting marks (such as U+202C),
 * and ASCII control characters, then trims surrounding whitespace.
 */
export function stripInvisibleChars(value: string): string {
  return value.replace(/\u00A0/g, " ").replace(INVISIBLE_OR_CONTROL_REGEX, "").trim();
}

export function tryNormalizeUkPhone(raw: string): string | null {
  const cleaned = stripInvisibleChars(raw).replace(/[\s\-().]/g, "");
  if (!cleaned) return null;

  let normalized = cleaned;
  if (normalized.startsWith("+")) {
    normalized = normalized.slice(1);
  }
  if (normalized.startsWith("0044")) {
    normalized = "44" + normalized.slice(4);
  }
  if (normalized.startsWith("4407")) {
    normalized = "447" + normalized.slice(4);
  } else if (normalized.startsWith("07")) {
    normalized = "447" + normalized.slice(2);
  }

  return UK_MOBILE_REGEX.test(normalized) ? normalized : null;
}

export function normalizeUkPhone(raw: string): string {
  const normalized = tryNormalizeUkPhone(raw);
  if (!normalized) {
    throw new Error(
      "Invalid UK mobile number. Expected a UK 07 / +447 / 447 number."
    );
  }
  return normalized;
}

/**
 * Masks a phone number for UI display only (never for raw logs).
 */
export function maskPhoneForDisplay(phone: string): string {
  const digits = stripInvisibleChars(phone).replace(/\D/g, "");
  if (digits.length < 4) {
    return "••••";
  }
  return `••••${digits.slice(-4)}`;
}

export function tryNormalizeUkPostcode(raw: string): string | null {
  const compact = stripInvisibleChars(raw).toUpperCase().replace(/\s+/g, "");
  if (!UK_POSTCODE_REGEX.test(compact)) {
    return null;
  }
  return `${compact.slice(0, -3)} ${compact.slice(-3)}`;
}

export function normalizeUkPostcode(raw: string): string {
  const normalized = tryNormalizeUkPostcode(raw);
  if (!normalized) {
    throw new Error("Invalid UK postcode format.");
  }
  return normalized;
}

/**
 * Extracts only the outward postcode area (non-PII, e.g. "SW1A" from "SW1A 2AA").
 */
export function extractPostcodeOutcode(postcode: string): string {
  const normalized = tryNormalizeUkPostcode(postcode);
  if (normalized) {
    return normalized.split(" ")[0];
  }
  const compact = stripInvisibleChars(postcode).toUpperCase().replace(/\s+/g, "");
  if (compact.length <= 3) {
    return compact;
  }
  return compact.slice(0, Math.max(compact.length - 3, 2));
}

export function tryNormalizePropertyIdentifier(raw: string): string | null {
  const cleaned = stripInvisibleChars(raw).replace(/\s+/g, " ");
  if (cleaned.length < 1 || cleaned.length > 100) {
    return null;
  }
  return cleaned;
}

export function normalizePropertyIdentifier(raw: string): string {
  const normalized = tryNormalizePropertyIdentifier(raw);
  if (!normalized) {
    throw new Error("House number or property name must be 1 to 100 characters.");
  }
  return normalized;
}

export function buildAddressKey({
  councilSlug,
  uprn,
  postcode,
  houseNumber,
}: {
  councilSlug?: string | null;
  uprn?: string | null;
  postcode: string;
  houseNumber: string;
}): string {
  const slug = (councilSlug ? stripInvisibleChars(councilSlug) : "unknown")
    .toLowerCase()
    .replace(/\s+/g, "-");

  const cleanUprn = uprn ? stripInvisibleChars(uprn).replace(/\s+/g, "") : "";
  if (cleanUprn) {
    return `${slug}:uprn:${cleanUprn.toLowerCase()}`;
  }

  const normalizedPostcode =
    tryNormalizeUkPostcode(postcode) ??
    stripInvisibleChars(postcode).toUpperCase().replace(/\s+/g, "");
  const compactPostcode = normalizedPostcode.replace(/\s+/g, "").toLowerCase();
  const cleanHouse = (
    tryNormalizePropertyIdentifier(houseNumber) ?? stripInvisibleChars(houseNumber)
  )
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return `${slug}:${compactPostcode}:${cleanHouse || "unknown"}`;
}
