import { NextResponse } from "next/server";
import { checkSmsBalance } from "@/functions/smsBalance";
import { isCronAuthorized } from "@/lib/cron/isCronAuthorized";
import { sendReminders } from "@/lib/reminders/sendReminders";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Runs about an hour after send-reminders. Texts only the people that run
 * missed, then checks the SMS balance once the night's texts are paid for.
 */
export async function GET(request: Request) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let summary = null;
  try {
    summary = await sendReminders({ isRetry: true });
  } catch (error) {
    console.error({
      msg: "Cron retry-reminders failed",
      error: error instanceof Error ? error.message : String(error),
    });
  }

  const credits = await checkSmsBalance();
  return NextResponse.json(
    { ok: summary !== null, summary, credits },
    { status: summary ? 200 : 500 }
  );
}
