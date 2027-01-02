import { getSmsEnv } from "../lib/env";
import { postToAlertsChannel } from "./discord/postToAlertsChannel";
import { getDaysLeft } from "../lib/credits/daysLeft";
import { logError } from "../lib/errors/logError";

/** Warn below either, so the warning keeps up as users grow. */
export const LOW_SMS_CREDITS = 50;
export const LOW_SMS_DAYS = 14;

/** VoodooSMS returns code 21, "You have no credits". */
export function isOutOfCredits(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error ?? "");
  return /"code":\s*21\b|(no|insufficient) credits/i.test(text);
}

/** Credits left on the SMS account. Reads only: it never sends a text. */
export async function getSmsCredits(timeoutMs = 10_000): Promise<number> {
  const { VOODOO_SMS_API_KEY } = getSmsEnv();
  if (!VOODOO_SMS_API_KEY) throw new Error("VOODOO_SMS_API_KEY is missing");
  const response = await fetch("https://api.voodoosms.com/credits", {
    headers: { Authorization: `Bearer ${VOODOO_SMS_API_KEY}` },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const body = await response.text();
  if (isOutOfCredits(body)) return 0;
  if (!response.ok) {
    throw new Error(`Voodoo credits HTTP ${response.status}`);
  }
  const amount = (JSON.parse(body) as { amount?: number | string }).amount;
  const credits = Number(amount ?? NaN);
  if (!Number.isFinite(credits)) {
    throw new Error("Voodoo credits response had no amount");
  }
  return credits;
}

/**
 * Warns us before the texts stop. Also warns when the balance cannot be read,
 * so a broken check is not mistaken for a healthy one.
 */
export async function checkSmsBalance(
  alertFn: typeof postToAlertsChannel = postToAlertsChannel,
  daysLeftFn: typeof getDaysLeft = getDaysLeft
): Promise<number | null> {
  if (getSmsEnv().SMS_MODE !== "live") return null;

  let credits: number;
  try {
    credits = await getSmsCredits();
  } catch (error) {
    await logError("Could not read the SMS balance", error);
    await alertFn({
      title: "Could not read the SMS balance",
      summary: "The daily credit check failed. Check the balance on VoodooSMS.",
    }).catch(() => {});
    return null;
  }

  const days = await daysLeftFn(credits).catch(async (error) => {
    await logError("Could not estimate how long SMS credits will last", error);
    return null;
  });
  console.info({ msg: "SMS balance", credits, days });
  if (credits < LOW_SMS_CREDITS || (days !== null && days < LOW_SMS_DAYS)) {
    await alertFn({
      title: "SMS credits are low",
      summary: `${credits} credits left on VoodooSMS${
        days === null ? "" : `, about ${days} days`
      }. Reminders and sign-up codes stop at 0, so top up soon.`,
    }).catch(() => {});
  }
  return credits;
}
