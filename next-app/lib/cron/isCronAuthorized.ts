import crypto from "node:crypto";
import { getCronEnv } from "@/lib/env";

/** Checks the `CRON_SECRET` bearer token in constant time. */
export function isCronAuthorized(request: Request): boolean {
  const { cronSecret } = getCronEnv();
  if (!cronSecret) return false;
  const provided = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${cronSecret}`);
  return (
    provided.length === expected.length &&
    crypto.timingSafeEqual(provided, expected)
  );
}
