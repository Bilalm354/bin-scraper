import { getGitHubEnv } from "../env";

export const SYNC_WORKFLOW_FILE = "sync-schedules.yml";

export interface DispatchResult {
  ok: boolean;
  status?: number;
  error?: string;
}

/**
 * Starts a GitHub Actions workflow through the workflow_dispatch API.
 * Needs a token with "Actions: write" on the repository (GITHUB_TOKEN on Vercel).
 */
export async function dispatchWorkflow({
  workflowFile = SYNC_WORKFLOW_FILE,
  ref = "main",
  inputs,
  timeoutMs = 9_000,
}: {
  workflowFile?: string;
  ref?: string;
  /** Anyone can read these on a public repository. Never put PII here. */
  inputs?: Record<string, string>;
  timeoutMs?: number;
} = {}): Promise<DispatchResult> {
  const { githubToken, githubRepository } = getGitHubEnv();
  if (!githubToken) {
    return { ok: false, error: "GITHUB_TOKEN is not set" };
  }

  const response = await fetch(
    `https://api.github.com/repos/${githubRepository}/actions/workflows/${workflowFile}/dispatches`,
    {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${githubToken}`,
        "Content-Type": "application/json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "bin-day-cron",
      },
      body: JSON.stringify({ ref, inputs }),
      signal: AbortSignal.timeout(timeoutMs),
    }
  );

  // GitHub answers 204 No Content (or 200 with run details on newer API versions).
  if (response.ok) {
    return { ok: true, status: response.status };
  }

  const text = await response.text().catch(() => "");
  return {
    ok: false,
    status: response.status,
    error: `GitHub responded with ${response.status}${text ? `: ${text.slice(0, 200)}` : ""}`,
  };
}
