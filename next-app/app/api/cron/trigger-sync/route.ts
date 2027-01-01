import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { postToAlertsChannel } from "@/functions/discord/postToAlertsChannel";
import { getCronEnv } from "@/lib/env";
import { dispatchWorkflow, SYNC_WORKFLOW_FILE } from "@/lib/github/dispatchWorkflow";
import { logError } from "@/lib/errors/logError";

export const dynamic = "force-dynamic";

function isAuthorized(request: Request, secret: string | undefined): boolean {
  if (!secret) {
    return false;
  }
  const providedBuf = Buffer.from(request.headers.get("authorization") ?? "");
  const expectedBuf = Buffer.from(`Bearer ${secret}`);
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Vercel Cron starts the schedule sync on GitHub Actions on time.
 * The sync itself stays on GitHub because it needs Python and Chrome.
 * GitHub's own schedule in the workflow is a backup that skips itself
 * when this trigger has already started a run.
 */
async function handleCron(request: Request) {
  const { cronSecret } = getCronEnv();
  if (!isAuthorized(request, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let result;
  try {
    result = await dispatchWorkflow({ workflowFile: SYNC_WORKFLOW_FILE });
  } catch (error) {
    result = { ok: false, error: error instanceof Error ? error.message : String(error) };
  }

  if (result.ok) {
    console.log({ msg: "Dispatched schedule sync workflow", status: result.status });
    return NextResponse.json({ ok: true, dispatched: SYNC_WORKFLOW_FILE });
  }

  await logError("Failed to dispatch schedule sync workflow", result.error);
  await postToAlertsChannel({
    title: "Could not start the schedule sync",
    summary:
      "Vercel Cron failed to start the GitHub Actions sync. GitHub's backup schedule will still try to run it.",
    fields: [{ name: "Error", value: (result.error ?? "unknown").slice(0, 900) }],
  }).catch(() => {});

  return NextResponse.json({ ok: false, error: result.error }, { status: 502 });
}

export async function GET(request: Request) {
  return handleCron(request);
}

export async function POST(request: Request) {
  return handleCron(request);
}
