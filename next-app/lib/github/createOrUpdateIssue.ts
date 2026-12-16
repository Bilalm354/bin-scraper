import { getGitHubEnv } from "../env";

export function redactPotentialPii(text: string): string {
  return text
    .replace(/\b(?:\+?44|0)7\d{9}\b/g, "[REDACTED_PHONE]")
    .replace(
      /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
      "[REDACTED_EMAIL]"
    );
}

export interface CreateOrUpdateIssueInput {
  title: string;
  body: string;
  labels: string[];
  dedupKey: string;
  commentBody?: string;
}

export interface CreateOrUpdateIssueResult {
  action: "created" | "commented" | "skipped";
  issueNumber?: number;
  issueUrl?: string;
  reason?: string;
}

export async function createOrUpdateIssue({
  title,
  body,
  labels,
  dedupKey,
  commentBody,
}: CreateOrUpdateIssueInput): Promise<CreateOrUpdateIssueResult> {
  const { githubToken, githubRepository } = getGitHubEnv();
  if (!githubToken) {
    console.warn({
      msg: "Skipping GitHub issue creation: GITHUB_TOKEN is not set",
      dedupKey,
    });
    return { action: "skipped", reason: "GITHUB_TOKEN not set" };
  }

  const marker = `<!-- dedup:${dedupKey} -->`;
  const safeTitle = redactPotentialPii(title);
  const safeBody = `${marker}\n${redactPotentialPii(body)}`;

  const headers = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${githubToken}`,
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": "2022-11-28",
  };

  const listUrl = `https://api.github.com/repos/${githubRepository}/issues?state=open&per_page=100`;
  const listRes = await fetch(listUrl, { headers });
  if (!listRes.ok) {
    throw new Error(
      `GitHub issues list failed with HTTP ${listRes.status} ${listRes.statusText}`
    );
  }

  const openIssues = (await listRes.json()) as Array<{
    number: number;
    html_url: string;
    body?: string | null;
    pull_request?: unknown;
  }>;

  const existing = openIssues.find(
    (issue) => !issue.pull_request && issue.body?.includes(marker)
  );

  if (existing) {
    const commentRes = await fetch(
      `https://api.github.com/repos/${githubRepository}/issues/${existing.number}/comments`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          body: redactPotentialPii(commentBody || body),
        }),
      }
    );
    if (!commentRes.ok) {
      throw new Error(
        `GitHub issue comment failed with HTTP ${commentRes.status}`
      );
    }
    return {
      action: "commented",
      issueNumber: existing.number,
      issueUrl: existing.html_url,
    };
  }

  const createRes = await fetch(
    `https://api.github.com/repos/${githubRepository}/issues`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: safeTitle,
        body: safeBody,
        labels,
      }),
    }
  );

  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => "");
    throw new Error(
      `GitHub issue create failed with HTTP ${createRes.status}: ${errText.slice(0, 200)}`
    );
  }

  const created = (await createRes.json()) as {
    number: number;
    html_url: string;
  };

  return {
    action: "created",
    issueNumber: created.number,
    issueUrl: created.html_url,
  };
}

export interface CloseIssueByDedupKeyInput {
  dedupKey: string;
  commentBody: string;
}

export interface CloseIssueByDedupKeyResult {
  action: "closed" | "not_found" | "skipped";
  issueNumber?: number;
  issueUrl?: string;
  reason?: string;
}

export interface BatchCloseIssueResult extends CloseIssueByDedupKeyResult {
  dedupKey: string;
}

export async function closeIssuesByDedupKeys(
  entries: CloseIssueByDedupKeyInput[]
): Promise<BatchCloseIssueResult[]> {
  if (entries.length === 0) {
    return [];
  }

  const { githubToken, githubRepository } = getGitHubEnv();
  if (!githubToken) {
    console.warn({
      msg: "Skipping GitHub issue close: GITHUB_TOKEN is not set",
      dedupKeys: entries.map((e) => e.dedupKey),
    });
    return entries.map((e) => ({
      dedupKey: e.dedupKey,
      action: "skipped",
      reason: "GITHUB_TOKEN not set",
    }));
  }

  const headers = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${githubToken}`,
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": "2022-11-28",
  };

  const listUrl = `https://api.github.com/repos/${githubRepository}/issues?state=open&per_page=100`;
  const listRes = await fetch(listUrl, { headers });
  if (!listRes.ok) {
    throw new Error(
      `GitHub issues list failed with HTTP ${listRes.status} ${listRes.statusText}`
    );
  }

  const openIssues = (await listRes.json()) as Array<{
    number: number;
    html_url: string;
    body?: string | null;
    pull_request?: unknown;
  }>;

  const results: BatchCloseIssueResult[] = [];
  const closedNumbers = new Set<number>();

  for (const entry of entries) {
    const marker = `<!-- dedup:${entry.dedupKey} -->`;
    const existing = openIssues.find(
      (issue) =>
        !issue.pull_request &&
        !closedNumbers.has(issue.number) &&
        issue.body?.includes(marker)
    );

    if (!existing) {
      results.push({ dedupKey: entry.dedupKey, action: "not_found" });
      continue;
    }

    const commentRes = await fetch(
      `https://api.github.com/repos/${githubRepository}/issues/${existing.number}/comments`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          body: redactPotentialPii(entry.commentBody),
        }),
      }
    );
    if (!commentRes.ok) {
      throw new Error(
        `GitHub issue close comment failed with HTTP ${commentRes.status}`
      );
    }

    const closeRes = await fetch(
      `https://api.github.com/repos/${githubRepository}/issues/${existing.number}`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          state: "closed",
          state_reason: "completed",
        }),
      }
    );
    if (!closeRes.ok) {
      throw new Error(
        `GitHub issue close failed with HTTP ${closeRes.status}`
      );
    }

    closedNumbers.add(existing.number);
    results.push({
      dedupKey: entry.dedupKey,
      action: "closed",
      issueNumber: existing.number,
      issueUrl: existing.html_url,
    });
  }

  return results;
}

export async function closeIssueByDedupKey(
  input: CloseIssueByDedupKeyInput
): Promise<CloseIssueByDedupKeyResult> {
  const [result] = await closeIssuesByDedupKeys([input]);
  if (!result) {
    return { action: "not_found" };
  }
  const { dedupKey: _dedupKey, ...rest } = result;
  void _dedupKey;
  return rest;
}
