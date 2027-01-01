const MAX_LENGTH = 500;

/** Removes personal data that an error message might repeat back to us. */
export function redactText(raw: string): string {
  return raw
    .replace(/\/r\/[\w-]+/g, "/r/[token]")
    .replace(/\?\S*=\S*/g, "?[query]")
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+/g, "[email]")
    .replace(/\+?\d(?:[\s-]?\d){9,}/g, "[number]")
    .replace(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/gi, "[postcode]")
    .slice(0, MAX_LENGTH);
}
