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
