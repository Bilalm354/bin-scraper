import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCronEnv } from "@/lib/env";
import { sendReminders } from "@/lib/reminders/sendReminders";

export const dynamic = "force-dynamic";
/** The default is 10 seconds, which nine texts already used up. */
export const maxDuration = 60;

function isAuthorized(request: Request, secret: string | undefined): boolean {
  if (!secret) {
    return false;
  }
  const authHeader = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const providedBuf = Buffer.from(authHeader);
  const expectedBuf = Buffer.from(expected);
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

async function handleCron(request: Request) {
  const { cronSecret } = getCronEnv();
  if (!isAuthorized(request, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const summary = await sendReminders();
    return NextResponse.json({ ok: true, summary });
  } catch (error) {
    console.error({
      msg: "Cron send-reminders failed",
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { ok: false, error: "Failed processing reminders" },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  return handleCron(request);
}

export async function POST(request: Request) {
  return handleCron(request);
}
