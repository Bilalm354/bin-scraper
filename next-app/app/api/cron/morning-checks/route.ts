import { NextResponse } from "next/server";
import { isCronAuthorized } from "@/lib/cron/isCronAuthorized";
import { checkDeliveries } from "@/lib/deliveries/checkDeliveries";
import { deleteOldErrors, logError } from "@/lib/errors/logError";
import { postWeeklySummary } from "@/lib/reports/weeklySummary";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Checks that last night's texts arrived, posts the weekly summary on Mondays,
 * then deletes old saved errors.
 */
export async function GET(request: Request) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let ok = true;
  const deliveries = await checkDeliveries().catch(async (error) => {
    ok = false;
    await logError("Delivery check failed", error);
    return null;
  });
  // After the delivery check, so last night's results are in it.
  await postWeeklySummary().catch(async (error) => {
    ok = false;
    await logError("Weekly summary failed", error);
  });
  await deleteOldErrors().catch(async (error) => {
    ok = false;
    await logError("Could not delete old errors", error);
  });
  return NextResponse.json({ ok, deliveries }, { status: ok ? 200 : 500 });
}
