import { NextResponse } from "next/server";
import { checkSmsBalance } from "@/functions/smsBalance";
import { isCronAuthorized } from "@/lib/cron/isCronAuthorized";
import { getUkTomorrowDateString } from "@/lib/date/ukDate";
import { checkDeliveries } from "@/lib/deliveries/checkDeliveries";
import { sendReminders } from "@/lib/reminders/sendReminders";
import { logError } from "@/lib/errors/logError";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Runs about an hour after send-reminders. Texts only the people that run
 * missed, or whose text was reported as not delivered, then checks the SMS balance once the night's texts are paid for.
 */
export async function GET(request: Request) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // A failed check must not stop the retry itself.
  await checkDeliveries({ resendFor: getUkTomorrowDateString() }).catch(
    (error) => logError("Evening delivery check failed", error)
  );

  let summary = null;
  try {
    summary = await sendReminders({ isRetry: true });
  } catch (error) {
    await logError("Cron retry-reminders failed", error);
  }

  const credits = await checkSmsBalance();
  return NextResponse.json(
    { ok: summary !== null, summary, credits },
    { status: summary ? 200 : 500 }
  );
}
